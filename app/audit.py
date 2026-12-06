"""Append-only audit trail for security-relevant actions."""
from __future__ import annotations

from fastapi import Request
from sqlalchemy.orm import Session

from .db import AuditLog


def audit(db: Session, request: Request, action: str, target: str = "", detail: str = "", actor: str = "", role: str = ""):
    p = getattr(request.state, "principal", None)
    db.add(AuditLog(actor=actor or (p.username if p else "anonymous"), role=role or (p.role if p else None),
                    action=action, target=target[:80], detail=detail[:300],
                    ip=request.client.host if request.client else None,
                    request_id=getattr(request.state, "request_id", None)))
