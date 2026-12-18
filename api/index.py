"""Vercel Serverless ASGI entrypoint for PROJECT NULL."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("NULL_SEEDS_DIR", str(ROOT_DIR / "data" / "seeds"))
if os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"):
    ephemeral_dir = Path(tempfile.gettempdir()) / "project_null_data"
    os.environ.setdefault("NULL_DATA_DIR", str(ephemeral_dir))
    os.environ.setdefault("NULL_DB_PATH", str(ephemeral_dir / "null.db"))

from app.main import app  # noqa: E402, F401
