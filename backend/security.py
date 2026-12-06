"""Emergency-token security.

The command centre issues each dispatched ambulance a signed token
(HMAC-SHA256 over a JSON payload, JWT-style "payload.signature").
A signal-priority request is accepted only if:
  1. the signature is valid (token was issued by this server),
  2. the token has not expired,
  3. the vehicle is in the emergency-vehicle registry,
  4. the mission the token belongs to is still active,
  5. the request timestamp is fresh (prevents delayed replays),
  6. the nonce was never used before (prevents copy-paste replays).
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time

from . import config


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def load_secret() -> bytes:
    """Load the server signing key, creating a random one on first run."""
    config.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    if config.SECRET_FILE.exists():
        return config.SECRET_FILE.read_bytes()
    key = secrets.token_bytes(32)
    config.SECRET_FILE.write_bytes(key)
    return key


_SECRET = None


def secret() -> bytes:
    global _SECRET
    if _SECRET is None:
        _SECRET = load_secret()
    return _SECRET


def issue_token(vehicle_id: str, mission_id: int, ttl: int | None = None) -> tuple[str, int]:
    exp = int(time.time()) + (ttl or config.TOKEN_TTL_S)
    payload = {"vid": vehicle_id, "mid": mission_id, "exp": exp, "jti": secrets.token_hex(6)}
    body = _b64(json.dumps(payload, separators=(",", ":")).encode())
    sig = _b64(hmac.new(secret(), body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}", exp


class TokenError(ValueError):
    pass


def verify_token(token: str) -> dict:
    """Return the payload if the token is genuine and unexpired, else raise TokenError."""
    try:
        body, sig = token.split(".")
    except ValueError:
        raise TokenError("malformed token")
    expected = _b64(hmac.new(secret(), body.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(expected, sig):
        raise TokenError("invalid signature (token not issued by the command centre)")
    try:
        payload = json.loads(_unb64(body))
    except Exception:
        raise TokenError("unreadable token payload")
    if payload.get("exp", 0) < time.time():
        raise TokenError("token expired")
    return payload
