"""Backend API tests.  Run:  python -m pytest -q"""
import base64
import os
import tempfile
import time
import uuid

import pytest

_tmp = tempfile.mkdtemp()
os.environ["EMO_STORAGE"] = _tmp
os.environ["EMO_DB"] = os.path.join(_tmp, "test.db")

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402

client = TestClient(app)


def dispatch(vid="KA-09-AMB-001"):
    r = client.post("/api/dispatch", json={"vehicle_id": vid, "incident_type": "Stroke", "severity": "Critical",
                                           "site": "J5 Bannimantap Jn", "hospital": "Apollo BGS Hospital"})
    assert r.status_code == 200, r.text
    return r.json()


def request(token, nonce=None, ts=None, junction="J6"):
    return client.post("/api/priority-request", json={
        "token": token, "junction": junction, "eta_s": 25,
        "ts_ms": ts if ts is not None else int(time.time() * 1000),
        "nonce": nonce or uuid.uuid4().hex}).json()


def test_health_and_reference_data():
    assert client.get("/api/health").json()["status"] == "ok"
    assert len(client.get("/api/hospitals").json()) == 5
    assert len(client.get("/api/world").json()["junctions"]) == 20
    assert all("key" not in v for v in client.get("/api/vehicles").json())  # no secrets exposed


def test_unregistered_vehicle_cannot_dispatch():
    r = client.post("/api/dispatch", json={"vehicle_id": "KA-09-MX-4471"})
    assert r.status_code == 403


def test_genuine_request_is_accepted():
    d = dispatch()
    res = request(d["token"])
    assert res["accepted"] is True
    assert all(res["checks"].values())


def test_forged_token_is_rejected():
    d = dispatch()
    body, sig = d["token"].split(".")
    res = request(body + "." + sig[:-2] + ("AA" if sig[-2:] != "AA" else "BB"))
    assert res["accepted"] is False and "signature" in res["reason"]


def test_replayed_request_is_rejected():
    d = dispatch()
    n = uuid.uuid4().hex
    assert request(d["token"], nonce=n)["accepted"] is True
    again = request(d["token"], nonce=n)
    assert again["accepted"] is False and "replay" in again["reason"]


def test_stale_request_is_rejected():
    d = dispatch()
    res = request(d["token"], ts=int((time.time() - 3600) * 1000))
    assert res["accepted"] is False and "old" in res["reason"]


def test_unknown_junction_is_rejected():
    d = dispatch()
    assert request(d["token"], junction="J99")["accepted"] is False


def test_completed_mission_token_stops_working():
    d = dispatch()
    client.post(f"/api/missions/{d['mission_id']}/complete", json={"report": {"saved_s": 120}})
    res = request(d["token"])
    assert res["accepted"] is False and "not active" in res["reason"]
    m = client.get(f"/api/missions/{d['mission_id']}").json()
    assert m["status"] == "COMPLETED" and m["report"]["saved_s"] == 120


def test_violation_with_image_is_stored_and_served():
    png = base64.b64encode(bytes.fromhex(
        "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
        "1f15c4890000000d49444154789c63000100000500010d0a2db40000000049454e44ae426082")).decode()
    r = client.post("/api/violations", json={"plate": "KA-09-SIM-123", "vehicle_type": "Car", "ambulance": "A",
                                             "junction": "J6", "delay_s": 3.2, "image_data_url": "data:image/png;base64," + png})
    assert r.status_code == 200
    url = r.json()["image_url"]
    assert client.get(url).status_code == 200
    assert client.get("/api/violations").json()[0]["plate"] == "KA-09-SIM-123"


def test_bad_image_is_refused():
    r = client.post("/api/violations", json={"plate": "X", "image_data_url": "data:text/html;base64,PGgxPg=="})
    assert r.status_code == 400


def test_events_and_stats():
    client.post("/api/events", json={"events": [{"t": 1.0, "cat": "sys", "text": "hello"}]})
    assert client.get("/api/events").json()[0]["text"] == "hello"
    s = client.get("/api/stats").json()
    assert s["missions_total"] >= 1 and s["priority_requests_rejected"] >= 1


def test_live_stream_reaches_monitor():
    with client.websocket_connect("/ws/live?role=monitor") as mon, client.websocket_connect("/ws/live?role=sim") as sim:
        sim.send_text('{"type":"snapshot","t":1,"ambs":[]}')
        assert '"snapshot"' in mon.receive_text()


def test_frontend_is_served():
    assert "AI EMERGENCY MOBILITY ORCHESTRATOR" in client.get("/").text.upper()
    assert client.get("/monitor.html").status_code == 200
