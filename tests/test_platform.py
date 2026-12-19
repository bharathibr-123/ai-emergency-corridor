"""Platform tests: auth, RBAC, audit, signed-token verification, evidence, sensors, metrics, live stream."""
import asyncio
import base64
import json
import subprocess
import sys
import time
import uuid

import pytest
from starlette.websockets import WebSocketDisconnect

from app import config, security
from tests.conftest import login

PNG = "data:image/png;base64," + base64.b64encode(
    base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")).decode()
DISPATCH = {"vehicle_id": "KA-09-AMB-001", "incident_type": "Stroke", "severity": "Critical",
            "site": "J5 Bannimantap Jn", "hospital": "Apollo BGS Hospital"}


def prio(client, token, nonce=None, ts=None, junction="J6"):
    return client.post("/api/priority-request", json={"token": token, "junction": junction, "eta_s": 25,
                       "ts_ms": ts if ts is not None else int(time.time() * 1000), "nonce": nonce or uuid.uuid4().hex}).json()


# ------------------------------------------------------------------ authentication
def test_login_wrong_password_and_unknown_user_look_identical(client, admin):
    a = client.post("/api/auth/login", json={"username": "admin", "password": "nope"})
    b = client.post("/api/auth/login", json={"username": "ghost", "password": "nope"})
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


def test_no_token_or_garbage_token_is_401(client):
    assert client.get("/api/missions").status_code == 401
    assert client.get("/api/missions", headers={"Authorization": "Bearer abc.def.ghi"}).status_code == 401


def test_account_locks_after_repeated_failures(client, admin):
    client.post("/api/auth/users", headers=admin, json={"username": "lockme", "password": "Passw0rd-lock", "role": "viewer"})
    for _ in range(config.LOGIN_MAX_FAILS):
        assert client.post("/api/auth/login", json={"username": "lockme", "password": "bad"}).status_code == 401
    r = client.post("/api/auth/login", json={"username": "lockme", "password": "Passw0rd-lock"})
    assert r.status_code == 429                      # correct password still refused while locked


def test_password_policy_and_duplicate_user(client, admin):
    weak = client.post("/api/auth/users", headers=admin, json={"username": "weak1", "password": "short", "role": "viewer"})
    assert weak.status_code == 422
    client.post("/api/auth/users", headers=admin, json={"username": "dup1", "password": "Passw0rd-dup1", "role": "viewer"})
    again = client.post("/api/auth/users", headers=admin, json={"username": "dup1", "password": "Passw0rd-dup1", "role": "viewer"})
    assert again.status_code == 409


def test_disabled_user_loses_access_immediately(client, admin):
    client.post("/api/auth/users", headers=admin, json={"username": "fired", "password": "Passw0rd-fired", "role": "dispatcher"})
    h = login(client, "fired", "Passw0rd-fired")
    assert client.get("/api/auth/me", headers=h).status_code == 200
    assert client.patch("/api/auth/users/fired", headers=admin, json={"active": False}).status_code == 200
    assert client.get("/api/auth/me", headers=h).status_code == 401      # same token, now refused


def test_admin_cannot_disable_self(client, admin):
    assert client.patch("/api/auth/users/admin", headers=admin, json={"active": False}).status_code == 400


# ------------------------------------------------------------------ role-based access control
def test_rbac_matrix(client, users):
    assert client.post("/api/dispatch", json=DISPATCH, headers=users["viewer"]).status_code == 403
    assert client.post("/api/dispatch", json=DISPATCH, headers=users["operator"]).status_code == 403
    assert client.post("/api/dispatch", json=DISPATCH, headers=users["sensor"]).status_code == 403
    assert client.post("/api/dispatch", json=DISPATCH, headers=users["dispatcher"]).status_code == 200
    assert client.get("/api/missions", headers=users["viewer"]).status_code == 200
    assert client.get("/api/missions", headers=users["sensor"]).status_code == 403     # sensors are write-only
    assert client.get("/api/auth/users", headers=users["dispatcher"]).status_code == 403
    assert client.get("/api/auth/users", headers=users["admin"]).status_code == 200


def test_unregistered_vehicle_cannot_be_dispatched(client, users):
    r = client.post("/api/dispatch", json={**DISPATCH, "vehicle_id": "FAKE-1"}, headers=users["dispatcher"])
    assert r.status_code == 403


# ------------------------------------------------------------------ audit trail
def test_audit_log_records_actions_and_is_admin_only(client, users):
    client.post("/api/dispatch", json=DISPATCH, headers=users["dispatcher"])
    rows = client.get("/api/audit?action=dispatch", headers=users["admin"]).json()
    assert rows and rows[0]["actor"] == "t-dispatcher" and rows[0]["request_id"]
    assert any(r["action"] == "login_failed" for r in client.get("/api/audit?limit=500", headers=users["admin"]).json())
    assert client.get("/api/audit", headers=users["dispatcher"]).status_code == 403


# ------------------------------------------------------------------ signed ambulance tokens
def test_priority_accept_forge_replay_expire_stale(client, users):
    d = client.post("/api/dispatch", json=DISPATCH, headers=users["dispatcher"]).json()
    tok = d["token"]
    n = uuid.uuid4().hex
    ok = prio(client, tok, nonce=n)
    assert ok["accepted"] and all(ok["checks"].values())
    assert prio(client, tok, nonce=n)["reason"].startswith("replayed")
    body, _ = tok.split(".")
    assert "invalid signature" in prio(client, body + ".AAAA")["reason"]
    expired, _ = security.issue_token("KA-09-AMB-001", d["mission_id"], ttl=-5)
    assert prio(client, expired)["reason"] == "token expired"
    assert prio(client, tok, ts=int((time.time() - 3600) * 1000))["reason"] == "request timestamp too old"
    assert prio(client, tok, junction="J99")["reason"] == "unknown junction"
    assert client.post(f"/api/missions/{d['mission_id']}/complete", json={"report": {"saved_s": 42}},
                       headers=users["dispatcher"]).status_code == 200
    assert prio(client, tok)["reason"] == "mission is not active"


def test_mission_detail_and_stats(client, users):
    d = client.post("/api/dispatch", json=DISPATCH, headers=users["dispatcher"]).json()
    prio(client, d["token"])
    m = client.get(f"/api/missions/{d['mission_id']}", headers=users["viewer"]).json()
    assert m["priority_requests"] and m["status"] == "ACTIVE"
    assert client.get("/api/stats", headers=users["viewer"]).json()["priority_requests_accepted"] >= 1
    assert client.get("/api/missions/999999", headers=users["viewer"]).status_code == 404


# ------------------------------------------------------------------ evidence
def test_evidence_upload_and_protected_download(client, users):
    r = client.post("/api/violations", headers=users["operator"], json={"plate": "KA09AB1234", "ambulance": "A", "image_data_url": PNG})
    assert r.status_code == 200
    url = r.json()["image_url"]
    assert client.get(url).status_code == 401                                  # no token, no image
    token = users["viewer"]["Authorization"].split()[1]
    assert client.get(url, params={"t": token}).status_code == 200             # <img> style access
    assert client.get("/evidence/../../etc/passwd", params={"t": token}).status_code == 404
    assert client.post("/api/violations", headers=users["viewer"], json={"plate": "X"}).status_code == 403
    assert client.post("/api/violations", headers=users["operator"],
                       json={"plate": "X", "image_data_url": "data:text/html;base64,AAAA"}).status_code == 400


# ------------------------------------------------------------------ sensors
def test_sensor_service_account(client, users):
    assert client.post("/api/sensors/queue", headers=users["sensor"], json={"junction": "J6", "queue": 7, "confidence": 0.9}).status_code == 200
    assert client.post("/api/sensors/siren", headers=users["sensor"],
                       json={"junction": "J6", "detected": True, "confidence": 0.95, "freq_hz": 1050}).status_code == 200
    assert client.post("/api/sensors/queue", headers=users["viewer"], json={"junction": "J6", "queue": 1}).status_code == 403
    assert client.post("/api/sensors/queue", headers=users["sensor"], json={"junction": "NOPE", "queue": 3}).status_code == 400
    assert client.post("/api/sensors/queue", headers=users["sensor"], json={"junction": "J6", "queue": -1}).status_code == 422
    latest = {(r["kind"], r["junction"]): r for r in client.get("/api/sensors/latest", headers=users["viewer"]).json()}
    assert latest[("queue", "J6")]["value"] == 7 and latest[("siren", "J6")]["value"] == 1.0


# ------------------------------------------------------------------ operations: health, metrics, rate limit, request ids
def test_health_ready_and_request_id(client):
    assert client.get("/healthz").json() == {"status": "alive"}
    r = client.get("/readyz")
    assert r.status_code == 200 and r.json()["checks"]["database"] == "ok"
    assert client.get("/api/health", headers={"X-Request-ID": "abc-123"}).headers["x-request-id"] == "abc-123"


def test_prometheus_metrics(client, users):
    prio(client, "x.y")
    text = client.get("/metrics").text
    for name in ("emo_http_requests_total", "emo_priority_requests_total", "emo_auth_events_total", "emo_missions_active"):
        assert name in text
    assert 'path="/api/priority-request"' in text                      # route template, not raw URL


def test_rate_limit(client, users, monkeypatch):
    from app import main
    monkeypatch.setattr(config, "RATE_LIMIT_PER_MIN", 3)
    main._hits.clear()
    codes = [client.post("/api/events", headers=users["operator"], json={"events": []}).status_code for _ in range(5)]
    assert codes == [200, 200, 200, 429, 429]
    main._hits.clear()


def test_production_refuses_weak_secrets(monkeypatch):
    monkeypatch.setattr(config, "ENV", "production")
    monkeypatch.setattr(config, "JWT_SECRET", "short")
    with pytest.raises(RuntimeError, match="EMO_JWT_SECRET"):
        config.validate()


# ------------------------------------------------------------------ live stream + event bus
def test_websocket_requires_role_and_streams(client, users):
    def tok(r):
        return users[r]["Authorization"].split()[1]

    for bad in ("/ws/live?role=monitor", f"/ws/live?role=sim&token={tok('viewer')}", "/ws/live?role=monitor&token=junk"):
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(bad):
                pass
    with client.websocket_connect(f"/ws/live?role=sim&token={tok('dispatcher')}") as sim:
        sim.send_text(json.dumps({"type": "snapshot", "clock": "08:00"}))
        with client.websocket_connect(f"/ws/live?role=monitor&token={tok('viewer')}") as mon:
            assert json.loads(mon.receive_text())["clock"] == "08:00"


def test_event_bus_fanout_and_slow_consumer():
    from app.eventbus import InMemoryBus

    async def go():
        bus = InMemoryBus()
        a, b = await bus.subscribe("c"), await bus.subscribe("c")
        await bus.publish("c", "one")
        assert await a.get() == "one" and await b.get() == "one" and await bus.latest("c") == "one"
        for i in range(80):                                       # slow consumer never blocks the publisher
            await bus.publish("c", str(i))
        assert a.q.qsize() == 50 and await a.get() == "30"
    asyncio.run(go())


def test_alembic_migration_builds_the_schema(tmp_path):
    env = {**__import__("os").environ, "EMO_DATABASE_URL": f"sqlite:///{tmp_path}/m.db", "EMO_STORAGE": str(tmp_path)}
    r = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], env=env, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    import sqlite3
    tables = {t[0] for t in sqlite3.connect(tmp_path / "m.db").execute("select name from sqlite_master where type='table'")}
    assert {"users", "missions", "audit_log", "sensor_obs", "nonces", "optimizer_runs"} <= tables


@pytest.mark.skipif(not __import__("os").environ.get("EMO_TEST_REDIS_URL"), reason="set EMO_TEST_REDIS_URL to test the Redis bus")
def test_redis_bus_shares_stream_between_processes():
    from app.eventbus import RedisBus
    url = __import__("os").environ["EMO_TEST_REDIS_URL"]

    async def go():
        publisher, consumer = RedisBus(url), RedisBus(url)          # two separate "API workers"
        sub = await consumer.subscribe("live")
        await asyncio.sleep(0.2)
        await publisher.publish("live", '{"type":"snapshot","n":1}')
        assert json.loads(await asyncio.wait_for(sub.get(), 3))["n"] == 1
        assert json.loads(await consumer.latest("live"))["n"] == 1
        assert await consumer.ping()
        await publisher.close(); await consumer.close()
    asyncio.run(go())


# ------------------------------------------------------------------ v2.3 hardening
def test_change_password_revokes_old_tokens(client, admin):
    client.post("/api/auth/users", headers=admin, json={"username": "rot1", "password": "Passw0rd-rot1", "role": "dispatcher"})
    old = login(client, "rot1", "Passw0rd-rot1")
    assert client.post("/api/auth/change-password", headers=old,
                       json={"current_password": "wrong", "new_password": "N3w-Passw0rd-x"}).status_code == 401
    assert client.post("/api/auth/change-password", headers=old,
                       json={"current_password": "Passw0rd-rot1", "new_password": "Passw0rd-rot1"}).status_code == 422
    r = client.post("/api/auth/change-password", headers=old,
                    json={"current_password": "Passw0rd-rot1", "new_password": "N3w-Passw0rd-x"})
    assert r.status_code == 200
    assert client.get("/api/auth/me", headers=old).status_code == 401                          # old token revoked
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer " + r.json()["access_token"]}).status_code == 200
    assert client.post("/api/auth/login", json={"username": "rot1", "password": "Passw0rd-rot1"}).status_code == 401
    assert login(client, "rot1", "N3w-Passw0rd-x")


def test_logout_all_and_admin_reset_revoke_sessions(client, admin):
    client.post("/api/auth/users", headers=admin, json={"username": "rot2", "password": "Passw0rd-rot2", "role": "viewer"})
    a, b = login(client, "rot2", "Passw0rd-rot2"), login(client, "rot2", "Passw0rd-rot2")
    assert client.post("/api/auth/logout-all", headers=a).status_code == 200
    assert client.get("/api/auth/me", headers=a).status_code == 401 and client.get("/api/auth/me", headers=b).status_code == 401
    c = login(client, "rot2", "Passw0rd-rot2")
    client.patch("/api/auth/users/rot2", headers=admin, json={"password": "Admin-Reset-9x"})
    assert client.get("/api/auth/me", headers=c).status_code == 401
    acts = {r["action"] for r in client.get("/api/audit?limit=500", headers=admin).json()}
    assert {"password_changed", "logout_all"} <= acts


def test_security_headers_and_body_limit(client, users):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert client.get("/login.html").headers["x-frame-options"] == "DENY"                       # static files too
    big = client.post("/api/violations", headers=users["operator"], content=b"x" * 2_000_000)
    assert big.status_code == 413


# ------------------------------------------------------------------ v2.5 public demo mode + deployment limits
def test_demo_login_is_off_by_default_and_limited_when_on(client, admin, monkeypatch):
    assert client.post("/api/auth/demo-login").status_code == 404
    assert client.get("/api/health").json()["demo_mode"] is False
    monkeypatch.setattr(config, "DEMO_MODE", True)
    assert client.get("/api/health").json()["demo_mode"] is True
    r = client.post("/api/auth/demo-login")
    assert r.status_code == 200 and r.json()["role"] == "dispatcher"
    h = {"Authorization": "Bearer " + r.json()["access_token"]}
    assert client.get("/api/auth/me", headers=h).json() == {"username": "demo", "role": "dispatcher"}
    assert client.get("/api/auth/users", headers=h).status_code == 403                  # no user management
    assert client.get("/api/audit", headers=h).status_code == 403                       # no audit access
    assert client.post("/api/dispatch", headers=h, json=DISPATCH).status_code == 200    # but the simulator works
    assert client.post("/api/auth/login", json={"username": "demo", "password": "anything"}).status_code == 401   # no password login
    assert any(a["action"] == "demo_login" for a in client.get("/api/audit?limit=500", headers=admin).json())


def test_optimizer_limits_follow_the_deployment_settings(client, users, monkeypatch):
    monkeypatch.setattr(config, "OPT_MAX_QUBITS", 6)
    monkeypatch.setattr(config, "OPT_MAX_P", 1)
    assert client.get("/api/health").json()["optimizer"] == {"max_qubits": 6, "max_p": 1}
    assert client.post("/api/optimizer/run", headers=users["operator"], json={"junctions": 5, "p": 2}).status_code == 422
    big = client.post("/api/optimizer/run", headers=users["operator"], json={"junctions": 8, "p": 1}).json()
    assert big["qaoa_run"] is False and big["exact"] is True                            # classical solvers still run
    ok = client.post("/api/optimizer/run", headers=users["operator"], json={"junctions": 5, "p": 1}).json()
    assert ok["qaoa_run"] is True
