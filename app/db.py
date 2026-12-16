"""SQLAlchemy 2.0 models and session handling. Runs on PostgreSQL (production) or SQLite (dev/tests)."""
from __future__ import annotations

import time
from typing import Iterator, Optional

from sqlalchemy import Boolean, Float, Index, Integer, String, Text, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
from sqlalchemy.pool import StaticPool

from . import config


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(12))                    # viewer|operator|dispatcher|admin|sensor
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    token_version: Mapped[int] = mapped_column(Integer, default=0)         # bump to invalidate every issued login token
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[float] = mapped_column(Float, default=0)
    created_at: Mapped[float] = mapped_column(Float, default=time.time)


class Mission(Base):
    __tablename__ = "missions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    vehicle_id: Mapped[str] = mapped_column(String(32), index=True)
    unit: Mapped[Optional[str]] = mapped_column(String(40))
    incident_type: Mapped[Optional[str]] = mapped_column(String(40))
    severity: Mapped[Optional[str]] = mapped_column(String(20))
    site: Mapped[Optional[str]] = mapped_column(String(80))
    hospital: Mapped[Optional[str]] = mapped_column(String(80))
    city_condition: Mapped[Optional[str]] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(12), default="ACTIVE", index=True)
    created_by: Mapped[Optional[str]] = mapped_column(String(40))
    created_at: Mapped[float] = mapped_column(Float, default=time.time)
    completed_at: Mapped[Optional[float]] = mapped_column(Float)
    report_json: Mapped[Optional[str]] = mapped_column(Text)


class PriorityRequest(Base):
    __tablename__ = "priority_requests"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    mission_id: Mapped[Optional[int]] = mapped_column(Integer, index=True)
    vehicle_id: Mapped[Optional[str]] = mapped_column(String(32))
    junction: Mapped[Optional[str]] = mapped_column(String(12))
    eta_s: Mapped[Optional[float]] = mapped_column(Float)
    accepted: Mapped[int] = mapped_column(Integer)
    reason: Mapped[Optional[str]] = mapped_column(String(120))
    created_at: Mapped[float] = mapped_column(Float, default=time.time, index=True)


class Nonce(Base):
    __tablename__ = "nonces"
    nonce: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[float] = mapped_column(Float, default=time.time, index=True)


class Violation(Base):
    __tablename__ = "violations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plate: Mapped[str] = mapped_column(String(20))
    vehicle_type: Mapped[Optional[str]] = mapped_column(String(30))
    ambulance: Mapped[Optional[str]] = mapped_column(String(4))
    junction: Mapped[Optional[str]] = mapped_column(String(60))
    delay_s: Mapped[Optional[float]] = mapped_column(Float)
    sim_clock: Mapped[Optional[str]] = mapped_column(String(12))
    image_file: Mapped[Optional[str]] = mapped_column(String(80))
    created_at: Mapped[float] = mapped_column(Float, default=time.time)


class Event(Base):
    __tablename__ = "events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sim_time: Mapped[Optional[float]] = mapped_column(Float)
    category: Mapped[Optional[str]] = mapped_column(String(20))
    text: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[float] = mapped_column(Float, default=time.time)


class SensorObs(Base):
    __tablename__ = "sensor_obs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(12))
    junction: Mapped[str] = mapped_column(String(12))
    value: Mapped[Optional[float]] = mapped_column(Float)
    confidence: Mapped[Optional[float]] = mapped_column(Float)
    detail: Mapped[Optional[str]] = mapped_column(String(60))
    source: Mapped[Optional[str]] = mapped_column(String(40))
    created_at: Mapped[float] = mapped_column(Float, default=time.time)
    __table_args__ = (Index("ix_sensor_kind_junction", "kind", "junction", "id"),)


class OptimizerRun(Base):
    """One comparison of QAOA against classical solvers (full result stored as JSON)."""
    __tablename__ = "optimizer_runs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    created_at: Mapped[float] = mapped_column(Float, default=time.time, index=True)
    created_by: Mapped[str] = mapped_column(String(40))
    junctions: Mapped[int] = mapped_column(Integer)
    ambulances: Mapped[int] = mapped_column(Integer)
    seed: Mapped[int] = mapped_column(Integer)
    result_json: Mapped[str] = mapped_column(Text)


class AuditLog(Base):
    """Append-only record of who did what (security-relevant actions)."""
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ts: Mapped[float] = mapped_column(Float, default=time.time, index=True)
    actor: Mapped[str] = mapped_column(String(40), index=True)
    role: Mapped[Optional[str]] = mapped_column(String(12))
    action: Mapped[str] = mapped_column(String(40), index=True)
    target: Mapped[Optional[str]] = mapped_column(String(80))
    detail: Mapped[Optional[str]] = mapped_column(String(300))
    ip: Mapped[Optional[str]] = mapped_column(String(45))
    request_id: Mapped[Optional[str]] = mapped_column(String(36))


_engine = None
_Session = None


def engine():
    global _engine, _Session
    if _engine is None:
        url = config.DATABASE_URL
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)
        if url.startswith("sqlite"):
            config.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
            kw = {"connect_args": {"check_same_thread": False}}
            if ":memory:" in url:
                kw["poolclass"] = StaticPool
            _engine = create_engine(url, **kw)
        else:
            _engine = create_engine(url, pool_size=10, max_overflow=20, pool_pre_ping=True)
        _Session = sessionmaker(_engine, expire_on_commit=False)
    return _engine


def session() -> Session:
    engine()
    return _Session()


def get_db() -> Iterator[Session]:
    """FastAPI dependency. Endpoints commit explicitly; anything uncommitted is rolled back on close."""
    s = session()
    try:
        yield s
    finally:
        s.close()


def row(obj) -> dict:
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns}


def reset_engine() -> None:      # used by tests
    global _engine, _Session
    if _engine is not None:
        _engine.dispose()
    _engine = _Session = None
