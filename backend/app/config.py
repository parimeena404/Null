"""Runtime configuration for PROJECT NULL."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = BASE_DIR / "backend"
DATA_DIR = Path(os.environ.get("NULL_DATA_DIR", str(BASE_DIR / "data")))
ARTIFACTS_DIR = DATA_DIR / "artifacts"
BACKUPS_DIR = DATA_DIR / "backups"
SEEDS_DIR = DATA_DIR / "seeds"
DB_PATH = Path(os.environ.get("NULL_DB_PATH", str(DATA_DIR / "null.db")))
MIGRATIONS_DIR = Path(__file__).resolve().parent / "db" / "migrations"


def ensure_directories() -> None:
    """Ensure local data, artifact, backup, and seed directories exist."""
    for directory in (DATA_DIR, ARTIFACTS_DIR, BACKUPS_DIR, SEEDS_DIR):
        directory.mkdir(parents=True, exist_ok=True)
