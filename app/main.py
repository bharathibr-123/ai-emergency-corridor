"""AI Emergency Mobility Orchestrator: command-centre platform (FastAPI + PostgreSQL/SQLite + event bus)."""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
import secrets
import time
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import auth, config, optimizer_api, security
from . import observability as obs
from .audit import audit
from .db import AuditLog, Base, Event, Mission, Nonce, PriorityRequest, SensorObs, User, Violation, engine, get_db, row, session
from .eventbus import make_bus
from .security import Principal, require_role

log = logging.getLogger("emo")
bus = make_bus()


def _load(name):
    return json.loads((config.DATA_DIR / name).read_text(encoding="utf-8"))


HOSPITALS = _load("hospitals.json")["hospitals"]
VEHICLES = {v["vehicle_id"]: v for v in _load("vehicles.json")["vehicles"]}
WORLD = _load("junctions.json")
JUNCTIONS = {j["code"] for j in WORLD["junctions"]}
STARTED = time.time()


def init_database() -> None:
    """Apply schema: Alembic in production, create_all for dev/tests. Then make sure an admin exists."""
    if config.AUTO_MIGRATE:
        Base.metadata.create_all(engine())
    s = session()
    try:
        if s.scalar(select(func.count()).select_from(User)) == 0:
            pw = config.ADMIN_PASSWORD
            if not pw:
                if config.ENV == "production":
                    raise RuntimeError("EMO_ADMIN_PASSWORD must be set to create the first admin in production")
                pw = "Adm1n-" + secrets.token_urlsafe(10)
                log.warning("first start: created admin '%s' with generated password %s (set EMO_ADMIN_PASSWORD to choose)",
                            config.ADMIN_USER, pw)
            s.add(User(username=config.ADMIN_USER, password_hash=security.hash_password(pw), role="admin"))
            s.commit()
    finally:
        s.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    global bus
    obs.setup_logging()
    config.validate()
    init_database()
    if config.REDIS_URL:
        bus = make_bus(config.REDIS_URL)
    log.info("started v%s env=%s db=%s bus=%s", config.APP_VERSION, config.ENV,
             engine().dialect.name, type(bus).__name__)
    yield
    await bus.close()


app = FastAPI(title="AI Emergency Mobility Orchestrator API", version=config.APP_VERSION, lifespan=lifespan,
              description="Command-centre platform: JWT login with roles, signed ambulance tokens, missions, "
                          "enforcement evidence, real sensor feed, audit log, metrics and a live stream.")


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """Reject oversized bodies early and add browser hardening headers to every response."""
    try:
        too_big = int(request.headers.get("content-length", 0)) > config.MAX_BODY_BYTES
    except ValueError:
        too_big = True
    if too_big:
        return JSONResponse({"detail": "request body too large"}, status_code=413)
    resp = await call_next(request)
    resp.headers.update({
        "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        # The simulator is a single-origin app with inline scripts/styles; everything else is locked to 'self'.
        "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
                                   "img-src 'self' data: blob:; connect-src 'self' ws: wss:; media-src 'self' blob:; "
                                   "object-src 'none'; base-uri 'self'; frame-ancestors 'none'"})
    if config.ENV == "production" and request.headers.get("x-forwarded-proto") == "https":
        resp.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return resp


app.add_middleware(obs.ObservabilityMiddleware)
app.include_router(auth.router)
app.include_router(optimizer_api.router)

from .ratelimit import _hits, throttle, throttle_login  # noqa: E402,F401  (re-exported for tests)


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


class QueueObsIn(BaseModel):
    junction: str = Field(..., max_length=12)
    queue: int = Field(..., ge=0, le=200)
    confidence: float = Field(1.0, ge=0, le=1)
    source: str = Field("camera", max_length=40)


class SirenObsIn(BaseModel):
    junction: str = Field(..., max_length=12)
    detected: bool
    confidence: float = Field(..., ge=0, le=1)
    freq_hz: float = Field(0, ge=0, le=20000)
    source: str = Field("microphone", max_length=40)


# ------------------------------------------------------------------ health + metrics (unauthenticated, no data)
@app.get("/healthz", tags=["system"], include_in_schema=False)
def healthz():
    return {"status": "alive"}


@app.get("/readyz", tags=["system"])
async def readyz(db: Session = Depends(get_db)):
    checks = {}
    try:
        db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as e:
        checks["database"] = f"error: {type(e).__name__}"
    if hasattr(bus, "ping"):
        try:
            checks["redis"] = "ok" if await bus.ping() else "error"
        except Exception as e:
            checks["redis"] = f"error: {type(e).__name__}"
    ok = all(v == "ok" for v in checks.values())
    return JSONResponse({"ready": ok, "checks": checks}, status_code=200 if ok else 503)


@app.get("/metrics", include_in_schema=False)
def metrics(db: Session = Depends(get_db)):
    obs.MISSIONS_ACTIVE.set(db.scalar(select(func.count()).select_from(Mission).where(Mission.status == "ACTIVE")) or 0)
    return obs.metrics_response()


@app.get("/api/health", tags=["system"])
def health():
    return {"status": "ok", "version": config.APP_VERSION, "uptime_s": round(time.time() - STARTED),
            "database": engine().dialect.name, "bus": type(bus).__name__, "signing": "HMAC-SHA256", "simulation": True,
            "demo_mode": config.DEMO_MODE, "optimizer": {"max_qubits": config.OPT_MAX_QUBITS, "max_p": config.OPT_MAX_P}}


# ------------------------------------------------------------------ reference data (any signed-in user)
@app.get("/api/hospitals", tags=["reference"])
def hospitals(_: Principal = Depends(require_role("viewer"))):
    return HOSPITALS


@app.get("/api/vehicles", tags=["reference"])
def vehicles(_: Principal = Depends(require_role("viewer"))):
    return list(VEHICLES.values())


@app.get("/api/world", tags=["reference"])
def world(_: Principal = Depends(require_role("viewer"))):
    return WORLD


# ------------------------------------------------------------------ missions + signal-priority verification
@app.post("/api/dispatch", tags=["missions"], dependencies=[Depends(throttle)])
def dispatch(body: DispatchIn, request: Request, p: Principal = Depends(require_role("dispatcher")),
             db: Session = Depends(get_db)):
    """Create a mission and issue the ambulance a signed emergency token."""
    v = VEHICLES.get(body.vehicle_id)
    if not v:
        raise HTTPException(403, "vehicle is not in the emergency-vehicle registry")
    m = Mission(unit=v["unit"], created_by=p.username, **body.model_dump())
    db.add(m)
    db.flush()
    token, exp = security.issue_token(body.vehicle_id, m.id)
    audit(db, request, "dispatch", target=f"mission {m.id}", detail=f"{body.vehicle_id} {body.severity} -> {body.hospital}")
    db.commit()
    return {"mission_id": m.id, "token": token, "expires_in": exp - int(time.time()), "unit": v["unit"]}


def _use_nonce(db: Session, nonce: str) -> bool:
    try:
        with db.begin_nested():
            db.add(Nonce(nonce=nonce))
        return True
    except IntegrityError:
        return False


@app.post("/api/priority-request", tags=["missions"], dependencies=[Depends(throttle)])
def priority_request(body: PriorityIn, db: Session = Depends(get_db)):
    """Device endpoint: authenticated by the signed emergency token itself (signature, expiry, registry,
    active mission, freshness, replay)."""
    db.execute(delete(Nonce).where(Nonce.created_at < time.time() - config.NONCE_TTL_S))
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
        m = db.get(Mission, mid)
        checks["mission_active"] = bool(m and m.status == "ACTIVE")
        checks["freshness"] = abs(time.time() * 1000 - body.ts_ms) <= config.REQUEST_MAX_SKEW_S * 1000
        checks["replay"] = _use_nonce(db, body.nonce) if checks["freshness"] else False
        for k, msg in (("registry", "vehicle not registered"), ("mission_active", "mission is not active"),
                       ("freshness", "request timestamp too old"), ("replay", "replayed request (nonce reused)"),
                       ("junction", "unknown junction")):
            if not checks[k]:
                reason = msg
                break
    accepted = all(checks.values())
    db.add(PriorityRequest(mission_id=mid, vehicle_id=vid or "UNKNOWN", junction=body.junction, eta_s=body.eta_s,
                           accepted=int(accepted), reason=reason))
    db.commit()
    obs.PRIORITY.labels("accepted" if accepted else "rejected").inc()
    if not accepted:
        log.warning("priority request rejected: %s", reason, extra={"extra_fields": {"vehicle": vid, "junction": body.junction}})
    return {"accepted": accepted, "reason": reason, "checks": checks, "mission_id": mid}


@app.post("/api/missions/{mid}/complete", tags=["missions"], dependencies=[Depends(throttle)])
def complete(mid: int, body: CompleteIn, request: Request, p: Principal = Depends(require_role("dispatcher")),
             db: Session = Depends(get_db)):
    m = db.get(Mission, mid)
    if not m:
        raise HTTPException(404, "mission not found")
    m.status, m.completed_at, m.report_json = "COMPLETED", time.time(), json.dumps(body.report)
    audit(db, request, "mission_completed", target=f"mission {mid}")
    db.commit()
    return {"ok": True, "mission_id": mid}


def _mission_dict(m: Mission) -> dict:
    d = row(m)
    rj = d.pop("report_json", None)
    d["report"] = json.loads(rj) if rj else None
    return d


@app.get("/api/missions", tags=["missions"])
def missions(limit: int = 50, _: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    return [_mission_dict(m) for m in db.scalars(select(Mission).order_by(Mission.id.desc()).limit(min(limit, 500)))]


@app.get("/api/missions/{mid}", tags=["missions"])
def mission(mid: int, _: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    m = db.get(Mission, mid)
    if not m:
        raise HTTPException(404, "mission not found")
    d = _mission_dict(m)
    d["priority_requests"] = [row(r) for r in db.scalars(select(PriorityRequest).where(PriorityRequest.mission_id == mid)
                                                         .order_by(PriorityRequest.id))]
    return d


@app.get("/api/priority-requests", tags=["missions"])
def priority_requests(limit: int = 30, _: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    return [row(r) for r in db.scalars(select(PriorityRequest).order_by(PriorityRequest.id.desc()).limit(min(limit, 500)))]


# ------------------------------------------------------------------ enforcement evidence
_DATAURL = re.compile(r"^data:image/(jpeg|png);base64,([A-Za-z0-9+/=]+)$")


@app.post("/api/violations", tags=["enforcement"], dependencies=[Depends(throttle)])
def add_violation(body: ViolationIn, request: Request, p: Principal = Depends(require_role("operator")),
                  db: Session = Depends(get_db)):
    image_file = None
    if body.image_data_url:
        m = _DATAURL.match(body.image_data_url)
        if not m:
            raise HTTPException(400, "image must be a base64 JPEG/PNG data URL")
        raw = base64.b64decode(m.group(2))
        if len(raw) > config.MAX_IMAGE_BYTES:
            raise HTTPException(413, "image too large")
        config.EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
        plate = re.sub("[^A-Z0-9-]", "", body.plate.upper())
        image_file = f"ev_{int(time.time() * 1000)}_{plate}.{'jpg' if m.group(1) == 'jpeg' else 'png'}"
        (config.EVIDENCE_DIR / image_file).write_bytes(raw)
    v = Violation(plate=body.plate, vehicle_type=body.vehicle_type, ambulance=body.ambulance, junction=body.junction,
                  delay_s=body.delay_s, sim_clock=body.sim_clock, image_file=image_file)
    db.add(v)
    db.flush()
    audit(db, request, "violation_recorded", target=body.plate)
    db.commit()
    return {"id": v.id, "image_url": f"/evidence/{image_file}" if image_file else None,
            "note": "Simulated evidence. No challan is issued by this prototype."}


@app.get("/api/violations", tags=["enforcement"])
def violations(limit: int = 30, _: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    out = []
    for v in db.scalars(select(Violation).order_by(Violation.id.desc()).limit(min(limit, 500))):
        d = row(v)
        d["image_url"] = f"/evidence/{v.image_file}" if v.image_file else None
        out.append(d)
    return out


@app.get("/evidence/{name}", tags=["enforcement"])
def evidence(name: str, _: Principal = Depends(security.current_user_query)):
    if not re.fullmatch(r"ev_[0-9]+_[A-Z0-9-]*\.(jpg|png)", name):
        raise HTTPException(404)
    path = config.EVIDENCE_DIR / name
    if not path.exists():
        raise HTTPException(404)
    return FileResponse(path)


# ------------------------------------------------------------------ real sensor feed (service accounts allowed)
@app.post("/api/sensors/queue", tags=["sensors"], dependencies=[Depends(throttle)])
def sensor_queue(body: QueueObsIn, p: Principal = Depends(require_role("operator", allow_sensor=True)),
                 db: Session = Depends(get_db)):
    if body.junction not in JUNCTIONS:
        raise HTTPException(400, "unknown junction")
    db.add(SensorObs(kind="queue", junction=body.junction, value=body.queue, confidence=body.confidence,
                     detail="", source=body.source))
    db.commit()
    obs.SENSOR_OBS.labels("queue").inc()
    return {"ok": True}


@app.post("/api/sensors/siren", tags=["sensors"], dependencies=[Depends(throttle)])
def sensor_siren(body: SirenObsIn, p: Principal = Depends(require_role("operator", allow_sensor=True)),
                 db: Session = Depends(get_db)):
    if body.junction not in JUNCTIONS:
        raise HTTPException(400, "unknown junction")
    db.add(SensorObs(kind="siren", junction=body.junction, value=1.0 if body.detected else 0.0,
                     confidence=body.confidence, detail=f"{body.freq_hz:.0f} Hz", source=body.source))
    db.commit()
    obs.SENSOR_OBS.labels("siren").inc()
    return {"ok": True}


@app.get("/api/sensors/latest", tags=["sensors"])
def sensors_latest(_: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    latest = select(SensorObs.kind, SensorObs.junction, func.max(SensorObs.id).label("mid")).group_by(
        SensorObs.kind, SensorObs.junction).subquery()
    q = select(SensorObs).join(latest, SensorObs.id == latest.c.mid).order_by(SensorObs.junction, SensorObs.kind)
    return [row(s) for s in db.scalars(q)]


# ------------------------------------------------------------------ events, stats, audit
@app.post("/api/events", tags=["events"], dependencies=[Depends(throttle)])
def add_events(body: EventsIn, p: Principal = Depends(require_role("operator")), db: Session = Depends(get_db)):
    db.add_all([Event(sim_time=e.t, category=e.cat, text=e.text) for e in body.events])
    db.commit()
    return {"stored": len(body.events)}


@app.get("/api/events", tags=["events"])
def events(limit: int = 50, _: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    return [row(e) for e in db.scalars(select(Event).order_by(Event.id.desc()).limit(min(limit, 1000)))]


@app.get("/api/stats", tags=["system"])
def stats(_: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    def n(model, *where):
        return db.scalar(select(func.count()).select_from(model).where(*where)) or 0

    saved = 0.0
    done = db.scalars(select(Mission.report_json).where(Mission.status == "COMPLETED")).all()
    for rj in done:
        saved += (json.loads(rj) or {}).get("saved_s") or 0
    return {"missions_total": n(Mission), "missions_completed": len(done), "time_saved_total_s": round(saved, 1),
            "priority_requests_accepted": n(PriorityRequest, PriorityRequest.accepted == 1),
            "priority_requests_rejected": n(PriorityRequest, PriorityRequest.accepted == 0),
            "violations": n(Violation), "events": n(Event), "sensor_observations": n(SensorObs),
            "live_monitors": int(obs.WS_CLIENTS._value.get()), "simulator_connected": hub_state["sims"] > 0}


@app.get("/api/audit", tags=["system"])
def audit_log(limit: int = 100, action: Optional[str] = None, _: Principal = Depends(require_role("admin")),
              db: Session = Depends(get_db)):
    q = select(AuditLog).order_by(AuditLog.id.desc()).limit(min(limit, 1000))
    if action:
        q = q.where(AuditLog.action == action)
    return [row(a) for a in db.scalars(q)]


# ------------------------------------------------------------------ live stream (WebSocket over the event bus)
hub_state = {"sims": 0}
CH = "live"


def _ws_principal(ws: WebSocket) -> Optional[Principal]:
    tok = ws.query_params.get("token", "")
    s = session()
    try:
        return security.principal_from_token(tok, s)
    except HTTPException:
        return None
    finally:
        s.close()


@app.websocket("/ws/live")
async def live(ws: WebSocket, role: str = "monitor"):
    p = _ws_principal(ws)
    need = "dispatcher" if role == "sim" else "viewer"
    if not p or security.ROLE_RANK.get(p.role, -1) < security.ROLE_RANK[need]:
        await ws.close(code=4401 if not p else 4403)
        return
    await ws.accept()
    if role == "sim":
        hub_state["sims"] += 1
        try:
            while True:
                msg = await ws.receive_text()
                if len(msg) <= 200_000:
                    await bus.publish(CH, msg)
        except WebSocketDisconnect:
            pass
        finally:
            hub_state["sims"] -= 1
    else:
        sub = await bus.subscribe(CH)
        obs.WS_CLIENTS.inc()
        try:
            first = await bus.latest(CH)
            if first:
                await ws.send_text(first)
            while True:
                try:
                    await ws.send_text(await asyncio.wait_for(sub.get(), 30))
                except asyncio.TimeoutError:
                    await ws.send_text(json.dumps({"type": "ping"}))
        except Exception:
            pass
        finally:
            obs.WS_CLIENTS.dec()
            await sub.close()


# ------------------------------------------------------------------ frontend
@app.get("/monitor", include_in_schema=False)
def monitor_page():
    return RedirectResponse("/monitor.html")


app.mount("/", StaticFiles(directory=config.FRONTEND_DIR, html=True), name="frontend")
