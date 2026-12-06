"""Tiny stdlib HTTP helper so the sensor scripts need no extra dependency."""
import json
import os
import urllib.request


def _call(url, body, headers, timeout=5.0):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read() or b"{}"), r.status


def login(base: str, user: str, password: str) -> str:
    """Sign in with a 'sensor' service account and return the bearer token."""
    data, _ = _call(base.rstrip("/") + "/api/auth/login", {"username": user, "password": password}, {})
    return data["access_token"]


def resolve_token(args) -> str:
    """--token wins; else --user with the password from the EMO_SENSOR_PASSWORD environment variable."""
    if args.token:
        return args.token
    if args.user and args.post:
        return login(args.post, args.user, os.environ.get("EMO_SENSOR_PASSWORD", ""))
    return ""


def post_json(url: str, body: dict, token: str = "") -> bool:
    try:
        _call(url, body, {"Authorization": f"Bearer {token}"} if token else {})
        return True
    except Exception as e:  # network down, 401, 429 ...
        print(f"[post failed] {e}")
        return False
