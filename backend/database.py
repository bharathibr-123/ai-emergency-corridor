"""SQLite storage (standard library only). One shared connection guarded by a lock."""
from __future__ import annotations

import json
import sqlite3
import threading
import time

from . import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS missions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id TEXT NOT NULL,
    unit TEXT,
    incident_type TEXT,
    severity TEXT,
    site TEXT,
    hospital TEXT,
    city_condition TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    created_at REAL NOT NULL,
    completed_at REAL,
    report_json TEXT
);
CREATE TABLE IF NOT EXISTS priority_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mission_id INTEGER,
    vehicle_id TEXT,
    junction TEXT,
    eta_s REAL,
    accepted INTEGER NOT NULL,
    reason TEXT,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS nonces (
    nonce TEXT PRIMARY KEY,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS violations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plate TEXT NOT NULL,
    vehicle_type TEXT,
    ambulance TEXT,
    junction TEXT,
    delay_s REAL,
    sim_clock TEXT,
    image_file TEXT,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sim_time REAL,
    category TEXT,
    text TEXT,
    created_at REAL NOT NULL
);
"""


class DB:
    def __init__(self, path=None):
        self.path = str(path or config.DB_PATH)
        if self.path != ":memory:":
            config.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(self.path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.lock = threading.Lock()
        with self.lock:
            self.conn.executescript(SCHEMA)
            self.conn.commit()

    def execute(self, sql: str, args: tuple = ()) -> int:
        with self.lock:
            cur = self.conn.execute(sql, args)
            self.conn.commit()
            return cur.lastrowid

    def query(self, sql: str, args: tuple = ()) -> list[dict]:
        with self.lock:
            return [dict(r) for r in self.conn.execute(sql, args).fetchall()]

    def one(self, sql: str, args: tuple = ()):
        rows = self.query(sql, args)
        return rows[0] if rows else None

    # ---- missions ----
    def create_mission(self, **f) -> int:
        return self.execute(
            "INSERT INTO missions (vehicle_id, unit, incident_type, severity, site, hospital, city_condition, created_at)"
            " VALUES (?,?,?,?,?,?,?,?)",
            (f["vehicle_id"], f.get("unit"), f.get("incident_type"), f.get("severity"), f.get("site"),
             f.get("hospital"), f.get("city_condition"), time.time()),
        )

    def complete_mission(self, mid: int, report: dict) -> None:
        self.execute("UPDATE missions SET status='COMPLETED', completed_at=?, report_json=? WHERE id=?",
                     (time.time(), json.dumps(report), mid))

    def mission(self, mid: int):
        m = self.one("SELECT * FROM missions WHERE id=?", (mid,))
        if m and m.get("report_json"):
            m["report"] = json.loads(m.pop("report_json"))
        elif m:
            m.pop("report_json", None)
        return m

    # ---- replay protection ----
    def use_nonce(self, nonce: str) -> bool:
        """True the first time a nonce is seen, False on every reuse."""
        try:
            self.execute("INSERT INTO nonces (nonce, created_at) VALUES (?,?)", (nonce, time.time()))
            return True
        except sqlite3.IntegrityError:
            return False
