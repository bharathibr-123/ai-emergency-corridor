"""Runtime configuration. Everything comes from environment variables (12-factor); see .env.example."""
from __future__ import annotations

import os
import secrets
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT / "frontend"
DATA_DIR = Path(__file__).resolve().parent / "data"
STORAGE_DIR = Path(os.environ.get("EMO_STORAGE", ROOT / "storage"))
EVIDENCE_DIR = STORAGE_DIR / "evidence"

APP_VERSION = "2.5.0"
ENV = os.environ.get("EMO_ENV", "development")                      # development | test | production
DATABASE_URL = os.environ.get("EMO_DATABASE_URL", f"sqlite:///{STORAGE_DIR / 'orchestrator.db'}")
REDIS_URL = os.environ.get("EMO_REDIS_URL", "")                     # empty = in-process event bus
AUTO_MIGRATE = os.environ.get("EMO_AUTO_MIGRATE", "1" if ENV != "production" else "0") == "1"

JWT_SECRET = os.environ.get("EMO_JWT_SECRET", "")                   # signs human login tokens
SIGNING_KEY = os.environ.get("EMO_SIGNING_KEY", "")                 # signs ambulance emergency tokens
JWT_TTL_S = int(os.environ.get("EMO_JWT_TTL", 3600))
TOKEN_TTL_S = int(os.environ.get("EMO_TOKEN_TTL", 30 * 60))         # ambulance token lifetime
REQUEST_MAX_SKEW_S = int(os.environ.get("EMO_MAX_SKEW", 120))
NONCE_TTL_S = REQUEST_MAX_SKEW_S * 3
RATE_LIMIT_PER_MIN = int(os.environ.get("EMO_RATE_LIMIT", 600))     # per client IP, write endpoints
LOGIN_MAX_FAILS = int(os.environ.get("EMO_LOGIN_MAX_FAILS", 5))
LOGIN_LOCK_S = int(os.environ.get("EMO_LOGIN_LOCK_S", 300))
DEMO_MODE = os.environ.get("EMO_DEMO_MODE", "0") == "1"            # public demo: one-click sign-in as a limited demo account
OPT_MAX_QUBITS = int(os.environ.get("EMO_OPT_MAX_QUBITS", 14))      # QAOA is skipped above this many junctions (protects small hosts)
OPT_MAX_P = int(os.environ.get("EMO_OPT_MAX_P", 4))                 # deepest QAOA allowed per request
MAX_IMAGE_BYTES = 600_000
MAX_BODY_BYTES = 1_500_000                                          # evidence upload (base64 image) is the largest legitimate body
ADMIN_USER = os.environ.get("EMO_ADMIN_USER", "admin")
ADMIN_PASSWORD = os.environ.get("EMO_ADMIN_PASSWORD", "")
MIN_PASSWORD_LEN = 10


def _persisted(name: str, given: str) -> str:
    """Use the env value, else a random key persisted under storage/ (development convenience only)."""
    if given:
        return given
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    f = STORAGE_DIR / name
    if not f.exists():
        f.write_text(secrets.token_hex(32))
    return f.read_text().strip()


def jwt_secret() -> str:
    return _persisted("jwt_secret.key", JWT_SECRET)


def signing_key() -> bytes:
    return _persisted("signing_key.key", SIGNING_KEY).encode()


def validate() -> None:
    """Refuse to start in production with missing secrets."""
    if ENV == "production":
        missing = [n for n, v in (("EMO_JWT_SECRET", JWT_SECRET), ("EMO_SIGNING_KEY", SIGNING_KEY)) if len(v) < 32]
        if missing:
            raise RuntimeError(f"production requires strong values (>=32 chars) for: {', '.join(missing)}")
