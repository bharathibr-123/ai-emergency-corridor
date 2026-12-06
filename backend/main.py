"""AI Emergency Mobility Orchestrator: command-centre backend (FastAPI + SQLite).

Run:  uvicorn backend.main:app --port 8000      then open http://localhost:8000
Docs: http://localhost:8000/docs  (interactive API explorer)
"""
from __future__ import annotations

import asyncio
import base64
import json
import re
import time
from typing import Optional

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config, security
from .database import DB

app = FastAPI(
    title="AI Emergency Mobility Orchestrator API",
    version=config.APP_VERSION,
    description="Command-centre backend for the Mysuru emergency green-corridor digital twin. "
                "Issues signed emergency tokens, verifies signal-priority requests, stores missions, "
                "enforcement evidence and events, and streams live fleet positions to monitors.",
)

db = DB()
_load = lambda name: json.loads((config.DATA_DIR / name).read_text(encoding="utf-8"))
HOSPITALS = _load("hospitals.json")["hospitals"]
VEHICLES = {v["vehicle_id"]: v for v in _load("vehicles.json")["vehicles"]}
WORLD = _load("junctions.json")
JUNCTIONS = {j["code"] for j in WORLD["junctions"]}
STARTED = time.time()


# ------------------------------------------------------------------ schemas
class DispatchIn(BaseModel):
    vehicle_id: str = Field(..., max_length=32)
    incident_type: str = Field("General", max_length=40)
    severity: str = Field("Serious", max_length=20)
    site: str = Field("", max_length=80)
    hospital: str = Field("", max_length=80)
    city_condition: str = Field("normal", max_length=20)


class PriorityIn(BaseModel):
    token: str = Field(..., max_length=600)
    junction: str = Field(..., max_length=12)
    eta_s: float = Field(..., ge=0, le=3600)
    ts_ms: int
    nonce: str = Field(..., min_length=8, max_length=64)


class CompleteIn(BaseModel):
    report: dict


class ViolationIn(BaseModel):
    plate: str = Field(..., max_length=20)
    vehicle_type: str = Field("Vehicle", max_length=30)
    ambulance: str = Field("", max_length=4)
    junction: str = Field("", max_length=60)
    delay_s: float = Field(0, ge=0, le=3600)
    sim_clock: str = Field("", max_length=12)
    image_data_url: Optional[str] = None


class EventIn(BaseModel):
    t: float
    cat: str = Field(..., max_length=20)
    text: str = Field(..., max_length=600)


class EventsIn(BaseModel):
    events: list[EventIn] = Field(..., max_length=300)


# ------------------------------------------------------------------ reference data
@app.get("/api/health", tags=["system"])
def health():
    return {"status": "ok", "version": config.APP_VERSION, "uptime_s": round(time.time() - STARTED),
            "database": "sqlite", "signing": "HMAC-SHA256", "simulation": True}


@app.get("/api/hospitals", tags=["reference"])
def hospitals():
    return HOSPITALS


@app.get("/api/vehicles", tags=["reference"])
def vehicles():
    return list(VEHICLES.values())


@app.get("/api/world", tags=["reference"])
def world():
    return WORLD


# ------------------------------------------------------------------ missions + security
@app.post("/api/dispatch", tags=["missions"])
def dispatch(body: DispatchIn):
    """Create a mission and issue the ambulance a signed emergency token."""
    v = VEHICLES.get(body.vehicle_id)
    if not v:
        raise HTTPException(403, "vehicle is not in the emergency-vehicle registry")
    mid = db.create_mission(unit=v["unit"], **body.model_dump())
    token, exp = security.issue_token(body.vehicle_id, mid)
    return {"mission_id": mid, "token": token, "expires_in": exp - int(time.time()), "unit": v["unit"]}


@app.post("/api/priority-request", tags=["missions"])
def priority_request(body: PriorityIn):
    """Verify a signal-priority request (signature, expiry, registry, mission, freshness, replay)."""
    checks = {"signature": False, "expiry": False, "registry": False, "mission_active": False,
              "freshness": False, "replay": False, "junction": body.junction in JUNCTIONS}
    payload, reason = None, "accepted"
    try:
        payload = security.verify_token(body.token)
        checks["signature"] = checks["expiry"] = True
    except security.TokenError as e:
        reason = str(e)
        if "expired" in reason:
            checks["signature"] = True
    vid = payload.get("vid") if payload else None
    mid = payload.get("mid") if payload else None
    if payload:
        checks["registry"] = vid in VEHICLES
        m = db.one("SELECT status FROM missions WHERE id=?", (mid,))
        checks["mission_active"] = bool(m and m["status"] == "ACTIVE")
        checks["freshness"] = abs(time.time() * 1000 - body.ts_ms) <= config.REQUEST_MAX_SKEW_S * 1000
        checks["replay"] = db.use_nonce(body.nonce) if checks["freshness"] else False
        for k, msg in (("registry", "vehicle not registered"), ("mission_active", "mission is not active"),
                       ("freshness", "request timestamp too old"), ("replay", "replayed request (nonce reused)"),
                       ("junction", "unknown junction")):
            if not checks[k]:
                reason = msg
                break
    accepted = all(checks.values())
    db.execute("INSERT INTO priority_requests (mission_id, vehicle_id, junction, eta_s, accepted, reason, created_at)"
               " VALUES (?,?,?,?,?,?,?)", (mid, vid or "UNKNOWN", body.junction, body.eta_s, int(accepted), reason, time.time()))
    return {"accepted": accepted, "reason": reason, "checks": checks, "mission_id": mid}


@app.post("/api/missions/{mid}/complete", tags=["missions"])
def complete(mid: int, body: CompleteIn):
    if not db.one("SELECT id FROM missions WHERE id=?", (mid,)):
        raise HTTPException(404, "mission not found")
    db.complete_mission(mid, body.report)
    return {"ok": True, "mission_id": mid}


@app.get("/api/missions", tags=["missions"])
def missions(limit: int = 50):
    rows = db.query("SELECT * FROM missions ORDER BY id DESC LIMIT ?", (min(limit, 500),))
    for r in rows:
        rj = r.pop("report_json", None)
        r["report"] = json.loads(rj) if rj else None
    return rows


@app.get("/api/missions/{mid}", tags=["missions"])
def mission(mid: int):
    m = db.mission(mid)
    if not m:
        raise HTTPException(404, "mission not found")
    m["priority_requests"] = db.query("SELECT * FROM priority_requests WHERE mission_id=? ORDER BY id", (mid,))
    return m


@app.get("/api/priority-requests", tags=["missions"])
def priority_requests(limit: int = 30):
    return db.query("SELECT * FROM priority_requests ORDER BY id DESC LIMIT ?", (min(limit, 500),))


# ------------------------------------------------------------------ enforcement evidence
_DATAURL = re.compile(r"^data:image/(jpeg|png);base64,([A-Za-z0-9+/=]+)$")


@app.post("/api/violations", tags=["enforcement"])
def add_violation(body: ViolationIn):
    image_file = None
    if body.image_data_url:
        m = _DATAURL.match(body.image_data_url)
        if not m:
            raise HTTPException(400, "image must be a base64 JPEG/PNG data URL")
        raw = base64.b64decode(m.group(2))
        if len(raw) > config.MAX_IMAGE_BYTES:
            raise HTTPException(413, "image too large")
        config.EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
        image_file = f"ev_{int(time.time() * 1000)}_{re.sub('[^A-Z0-9-]', '', body.plate.upper())}.{'jpg' if m.group(1) == 'jpeg' else 'png'}"
        (config.EVIDENCE_DIR / image_file).write_bytes(raw)
    vid = db.execute("INSERT INTO violations (plate, vehicle_type, ambulance, junction, delay_s, sim_clock, image_file, created_at)"
                     " VALUES (?,?,?,?,?,?,?,?)", (body.plate, body.vehicle_type, body.ambulance, body.junction,
                                                   body.delay_s, body.sim_clock, image_file, time.time()))
    return {"id": vid, "image_url": f"/evidence/{image_file}" if image_file else None,
            "note": "Simulated evidence. No challan is issued by this prototype."}


@app.get("/api/violations", tags=["enforcement"])
def violations(limit: int = 30):
    rows = db.query("SELECT * FROM violations ORDER BY id DESC LIMIT ?", (min(limit, 500),))
    for r in rows:
        r["image_url"] = f"/evidence/{r['image_file']}" if r["image_file"] else None
    return rows


@app.get("/evidence/{name}", tags=["enforcement"])
def evidence(name: str):
    if not re.fullmatch(r"ev_[0-9]+_[A-Z0-9-]*\.(jpg|png)", name):
        raise HTTPException(404)
    path = config.EVIDENCE_DIR / name
    if not path.exists():
        raise HTTPException(404)
    return FileResponse(path)


# ------------------------------------------------------------------ events + stats
@app.post("/api/events", tags=["events"])
def add_events(body: EventsIn):
    now = time.time()
    for e in body.events:
        db.execute("INSERT INTO events (sim_time, category, text, created_at) VALUES (?,?,?,?)", (e.t, e.cat, e.text, now))
    return {"stored": len(body.events)}


@app.get("/api/events", tags=["events"])
def events(limit: int = 50):
    return db.query("SELECT * FROM events ORDER BY id DESC LIMIT ?", (min(limit, 1000),))


@app.get("/api/stats", tags=["system"])
def stats():
    done = db.query("SELECT report_json FROM missions WHERE status='COMPLETED'")
    saved = sum((json.loads(r["report_json"]) or {}).get("saved_s") or 0 for r in done)
    q = lambda sql: db.one(sql)["n"]
    return {
        "missions_total": q("SELECT COUNT(*) n FROM missions"),
        "missions_completed": len(done),
        "time_saved_total_s": round(saved, 1),
        "priority_requests_accepted": q("SELECT COUNT(*) n FROM priority_requests WHERE accepted=1"),
        "priority_requests_rejected": q("SELECT COUNT(*) n FROM priority_requests WHERE accepted=0"),
        "violations": q("SELECT COUNT(*) n FROM violations"),
        "events": q("SELECT COUNT(*) n FROM events"),
        "live_monitors": len(hub.monitors),
        "simulator_connected": hub.sim_count > 0,
    }


# ------------------------------------------------------------------ live stream (WebSocket)
class Hub:
    """The simulator pushes ~1 snapshot/s; every connected monitor receives it."""

    def __init__(self):
        self.monitors: set[WebSocket] = set()
        self.latest: Optional[str] = None
        self.sim_count = 0

    async def broadcast(self, msg: str):
        dead = []
        for ws in list(self.monitors):
            try:
                await ws.send_text(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.monitors.discard(ws)


hub = Hub()


@app.websocket("/ws/live")
async def live(ws: WebSocket, role: str = "monitor"):
    await ws.accept()
    if role == "sim":
        hub.sim_count += 1
        try:
            while True:
                msg = await ws.receive_text()
                if len(msg) > 200_000:
                    continue
                hub.latest = msg
                await hub.broadcast(msg)
        except WebSocketDisconnect:
            pass
        finally:
            hub.sim_count -= 1
    else:
        hub.monitors.add(ws)
        try:
            if hub.latest:
                await ws.send_text(hub.latest)
            while True:
                await asyncio.sleep(30)
                await ws.send_text(json.dumps({"type": "ping"}))
        except Exception:
            pass
        finally:
            hub.monitors.discard(ws)


# ------------------------------------------------------------------ frontend
@app.get("/monitor", include_in_schema=False)
def monitor_page():
    return RedirectResponse("/monitor.html")


app.mount("/", StaticFiles(directory=config.FRONTEND_DIR, html=True), name="frontend")
