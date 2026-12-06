"""Login, identity and user administration."""
from __future__ import annotations

import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import config, security
from .audit import audit
from .db import User, get_db
from .observability import AUTH_EVENTS

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginIn(BaseModel):
    username: str = Field(..., max_length=40)
    password: str = Field(..., max_length=200)


class UserIn(BaseModel):
    username: str = Field(..., min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(..., max_length=200)
    role: str


class UserPatch(BaseModel):
    active: Optional[bool] = None
    role: Optional[str] = None
    password: Optional[str] = Field(None, max_length=200)


@router.post("/login")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    from .main import throttle_login
    throttle_login(request)
    u = db.scalar(select(User).where(User.username == body.username))
    now = time.time()
    if u and u.locked_until > now:
        AUTH_EVENTS.labels("locked").inc()
        raise HTTPException(429, "account temporarily locked after repeated failures")
    ok = security.verify_password(body.password, u.password_hash if u else security._DUMMY) and bool(u and u.active)
    if not ok:
        if u:
            u.failed_logins += 1
            if u.failed_logins >= config.LOGIN_MAX_FAILS:
                u.locked_until, u.failed_logins = now + config.LOGIN_LOCK_S, 0
        audit(db, request, "login_failed", target=body.username, actor=body.username)
        db.commit()
        AUTH_EVENTS.labels("failed").inc()
        raise HTTPException(401, "invalid credentials")
    u.failed_logins, u.locked_until = 0, 0
    audit(db, request, "login", target=u.username, actor=u.username, role=u.role)
    db.commit()
    AUTH_EVENTS.labels("ok").inc()
    token, ttl = security.issue_jwt(u.username, u.role)
    return {"access_token": token, "token_type": "bearer", "expires_in": ttl, "role": u.role, "username": u.username}


@router.get("/me")
def me(p: security.Principal = Depends(security.current_user)):
    return {"username": p.username, "role": p.role}


@router.get("/users")
def users(_: security.Principal = Depends(security.require_role("admin")), db: Session = Depends(get_db)):
    return [{"username": u.username, "role": u.role, "active": u.active, "created_at": u.created_at}
            for u in db.scalars(select(User).order_by(User.id))]


@router.post("/users", status_code=201)
def create_user(body: UserIn, request: Request, p: security.Principal = Depends(security.require_role("admin")),
                db: Session = Depends(get_db)):
    if body.role not in security.ROLES:
        raise HTTPException(422, f"role must be one of {', '.join(security.ROLES)}")
    security.check_password_policy(body.password)
    if db.scalar(select(User).where(User.username == body.username)):
        raise HTTPException(409, "username already exists")
    db.add(User(username=body.username, password_hash=security.hash_password(body.password), role=body.role))
    audit(db, request, "user_created", target=body.username, detail=f"role={body.role}")
    db.commit()
    return {"username": body.username, "role": body.role}


@router.patch("/users/{username}")
def patch_user(username: str, body: UserPatch, request: Request,
               p: security.Principal = Depends(security.require_role("admin")), db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.username == username))
    if not u:
        raise HTTPException(404, "user not found")
    if u.username == p.username and (body.active is False or (body.role and body.role != "admin")):
        raise HTTPException(400, "admins cannot demote or disable themselves")
    changes = []
    if body.active is not None:
        u.active = body.active
        changes.append(f"active={body.active}")
    if body.role:
        if body.role not in security.ROLES:
            raise HTTPException(422, "unknown role")
        u.role = body.role
        changes.append(f"role={body.role}")
    if body.password:
        security.check_password_policy(body.password)
        u.password_hash, u.failed_logins, u.locked_until = security.hash_password(body.password), 0, 0
        changes.append("password reset")
    audit(db, request, "user_updated", target=username, detail=", ".join(changes))
    db.commit()
    return {"username": u.username, "role": u.role, "active": u.active}
