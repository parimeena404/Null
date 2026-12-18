"""Runtime configuration for PROJECT NULL."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = BASE_DIR / "backend"
SEEDS_DIR = Path(os.environ.get("NULL_SEEDS_DIR", str(BASE_DIR / "data" / "seeds")))


def _default_data_dir() -> Path:
    if os.environ.get("NULL_DATA_DIR"):
        return Path(os.environ["NULL_DATA_DIR"])
    # On read-only serverless platforms (e.g. Vercel), persist ephemeral runtime DB in /tmp
    if os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"):
        return Path(tempfile.gettempdir()) / "project_null_data"
    candidate = BASE_DIR / "data"
    try:
        candidate.mkdir(parents=True, exist_ok=True)
        probe = candidate / ".write_probe"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
        return candidate
    except OSError:
        return Path(tempfile.gettempdir()) / "project_null_data"


DATA_DIR = _default_data_dir()
ARTIFACTS_DIR = DATA_DIR / "artifacts"
BACKUPS_DIR = DATA_DIR / "backups"
DB_PATH = Path(os.environ.get("NULL_DB_PATH", str(DATA_DIR / "null.db")))
MIGRATIONS_DIR = Path(__file__).resolve().parent / "db" / "migrations"


def ensure_directories() -> None:
    """Ensure writable local data, artifact, and backup directories exist."""
    for directory in (DATA_DIR, ARTIFACTS_DIR, BACKUPS_DIR):
        directory.mkdir(parents=True, exist_ok=True)
    # Only create SEEDS_DIR if writable (it may be a read-only bundled folder on Vercel)
    try:
        SEEDS_DIR.mkdir(parents=True, exist_ok=True)
    except OSError:
        pass
