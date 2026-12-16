"""Command-line tools and helper modules: demo accounts, sensor HTTP helper, queue-counter CLI."""
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from tests.conftest import login


def test_demo_setup_creates_working_accounts(client, admin):
    from scripts import demo_setup
    created = demo_setup.main(["--password", "Demo-Passw0rd-1"])
    assert set(created) == {"demo-dispatcher", "demo-operator", "demo-viewer", "cam-sensor"}
    h = login(client, "demo-dispatcher", "Demo-Passw0rd-1")
    assert client.get("/api/auth/me", headers=h).json()["role"] == "dispatcher"
    assert demo_setup.main([]) == {}                                   # second run changes nothing
    again = demo_setup.main(["--reset"])
    assert len(again) == 4 and client.get("/api/auth/me", headers=h).status_code == 401   # reset revokes old sessions


def test_demo_setup_rejects_weak_password(client):
    from fastapi import HTTPException

    from scripts import demo_setup
    with pytest.raises(HTTPException):
        demo_setup.main(["--password", "weak"])


class _Stub(BaseHTTPRequestHandler):
    seen: list = []

    def do_POST(self):  # noqa: N802
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])) or b"{}")
        _Stub.seen.append((self.path, self.headers.get("Authorization"), body))
        out = json.dumps({"access_token": "tok-123"} if self.path.endswith("/login") else {"ok": True}).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *a):
        pass


def test_sensor_post_helper_sends_bearer_token_and_handles_failure(monkeypatch):
    from vision import _post
    srv = HTTPServer(("127.0.0.1", 0), _Stub)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"
    try:
        assert _post.post_json(base + "/api/sensors/queue", {"junction": "J6", "queue": 3}, "abc") is True
        assert _Stub.seen[-1] == ("/api/sensors/queue", "Bearer abc", {"junction": "J6", "queue": 3})
        assert _post.login(base, "cam", "pw") == "tok-123"
        monkeypatch.setenv("EMO_SENSOR_PASSWORD", "pw")

        class A:
            token, user, post = "", "cam", base
        assert _post.resolve_token(A) == "tok-123"
        A.token = "given"
        assert _post.resolve_token(A) == "given"
    finally:
        srv.shutdown()
    assert _post.post_json("http://127.0.0.1:9/x", {}, "t") is False       # nothing listening


def test_queue_counter_demo_cli_runs(monkeypatch, capsys):
    pytest.importorskip("cv2")
    import sys
    import time

    from vision import queue_counter
    monkeypatch.setattr(time, "sleep", lambda s: None)
    monkeypatch.setattr(sys, "argv", ["queue_counter", "--demo", "--every", "40"])
    queue_counter.main()
    out = capsys.readouterr().out
    assert "queue=7" in out and "(true: 7)" in out


def test_siren_demo_cli_runs(monkeypatch, capsys):
    import sys

    from vision import siren_detector
    monkeypatch.setattr(sys, "argv", ["siren_detector", "--demo"])
    siren_detector.main()
    out = capsys.readouterr().out
    assert "ambulance siren" in out and "siren=True" in out and out.count("siren=False") == 2
