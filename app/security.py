"""Password hashing, login JWTs, role checks and ambulance emergency tokens."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from dataclasses import dataclass
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import config
from .db import User, get_db

ROLE_RANK = {"viewer": 1, "operator": 2, "dispatcher": 3, "admin": 4, "sensor": 0}
ROLES = tuple(ROLE_RANK)
_SCRYPT = dict(n=2 ** 14, r=8, p=1, dklen=32)


# ------------------------------------------------------------------ passwords (scrypt, stdlib)
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt, h = stored.split("$")
        calc = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), **_SCRYPT)
        return hmac.compare_digest(calc, base64.b64decode(h))
    except Exception:
        return False


_DUMMY = hash_password("dummy-password-for-timing")


def check_password_policy(pw: str) -> None:
    if len(pw) < config.MIN_PASSWORD_LEN or pw.lower() == pw or not any(c.isdigit() for c in pw):
        raise HTTPException(422, f"password must be >= {config.MIN_PASSWORD_LEN} chars with upper-case and a digit")


# ------------------------------------------------------------------ login tokens (JWT HS256)
def issue_jwt(username: str, role: str, version: int = 0) -> tuple[str, int]:
    now = int(time.time())
    tok = jwt.encode({"sub": username, "role": role, "ver": version, "iat": now, "exp": now + config.JWT_TTL_S,
                      "jti": secrets.token_hex(8)}, config.jwt_secret(), algorithm="HS256")
    return tok, config.JWT_TTL_S


def decode_jwt(token: str) -> dict:
    try:
        return jwt.decode(token, config.jwt_secret(), algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.PyJWTError as e:
        raise HTTPException(401, "invalid or expired token", headers={"WWW-Authenticate": "Bearer"}) from e


@dataclass
class Principal:
    id: int
    username: str
    role: str


def principal_from_token(token: str, db: Session) -> Principal:
    claims = decode_jwt(token)
    u = db.scalar(select(User).where(User.username == claims["sub"]))
    if not u or not u.active:                       # role + active flag are read live: revocation is immediate
        raise HTTPException(401, "account disabled or removed")
    if claims.get("ver", 0) != u.token_version:     # password change / sign-out-everywhere invalidates older tokens
        raise HTTPException(401, "token revoked, sign in again", headers={"WWW-Authenticate": "Bearer"})
    return Principal(u.id, u.username, u.role)


def current_user(request: Request, db: Session = Depends(get_db)) -> Principal:
    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        raise HTTPException(401, "authentication required", headers={"WWW-Authenticate": "Bearer"})
    p = principal_from_token(auth[7:].strip(), db)
    request.state.principal = p
    return p


def current_user_query(request: Request, t: Optional[str] = None, db: Session = Depends(get_db)) -> Principal:
    """Same as current_user but also accepts ?t=<jwt> (needed for <img> tags that cannot send headers)."""
    if t:
        p = principal_from_token(t, db)
        request.state.principal = p
        return p
    return current_user(request, db)


def require_role(minimum: str, allow_sensor: bool = False):
    need = ROLE_RANK[minimum]

    def dep(p: Principal = Depends(current_user)) -> Principal:
        if (allow_sensor and p.role == "sensor") or ROLE_RANK.get(p.role, -1) >= need > 0:
            return p
        raise HTTPException(403, f"requires role '{minimum}' or higher")
    return dep


# ------------------------------------------------------------------ ambulance emergency tokens (device-level, HMAC)
def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


class TokenError(ValueError):
    pass


def issue_token(vehicle_id: str, mission_id: int, ttl: Optional[int] = None) -> tuple[str, int]:
    exp = int(time.time()) + (config.TOKEN_TTL_S if ttl is None else ttl)
    body = _b64(json.dumps({"vid": vehicle_id, "mid": mission_id, "exp": exp, "jti": secrets.token_hex(6)},
                           separators=(",", ":")).encode())
    return f"{body}." + _b64(hmac.new(config.signing_key(), body.encode(), hashlib.sha256).digest()), exp


def verify_token(token: str) -> dict:
    try:
        body, sig = token.split(".")
    except ValueError:
        raise TokenError("malformed token") from None
    expected = _b64(hmac.new(config.signing_key(), body.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(expected, sig):
        raise TokenError("invalid signature (token not issued by the command centre)")
    try:
        payload = json.loads(_unb64(body))
    except Exception:
        raise TokenError("unreadable token payload") from None
    if payload.get("exp", 0) < time.time():
        raise TokenError("token expired")
    return payload
