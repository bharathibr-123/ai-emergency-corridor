"""Runtime configuration. Every value can be overridden with an environment variable."""
from pathlib import Path
import os

ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT / "frontend"
DATA_DIR = Path(__file__).resolve().parent / "data"
STORAGE_DIR = Path(os.environ.get("EMO_STORAGE", ROOT / "storage"))
EVIDENCE_DIR = STORAGE_DIR / "evidence"
DB_PATH = Path(os.environ.get("EMO_DB", STORAGE_DIR / "orchestrator.db"))
SECRET_FILE = STORAGE_DIR / "server_secret.key"

TOKEN_TTL_S = int(os.environ.get("EMO_TOKEN_TTL", 30 * 60))     # emergency token lifetime
REQUEST_MAX_SKEW_S = int(os.environ.get("EMO_MAX_SKEW", 120))   # how old a priority request may be
MAX_IMAGE_BYTES = 600_000                                      # evidence snapshot size limit
APP_VERSION = "1.0.0"
