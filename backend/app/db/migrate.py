"""Versioned SQL migration runner for PROJECT NULL."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from app.config import MIGRATIONS_DIR
from app.db.connection import get_connection


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def apply_migrations(db_path: Path | None = None) -> list[str]:
    """Apply all pending SQL migrations in lexical order and return applied versions."""
    conn = get_connection(db_path)
    applied_now: list[str] = []
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                applied_at TEXT NOT NULL
            );
            """
        )
        conn.commit()

        existing = {
            row["version"]
            for row in conn.execute("SELECT version FROM schema_migrations").fetchall()
        }

        migration_files = sorted(MIGRATIONS_DIR.glob("*.sql"))
        for sql_file in migration_files:
            version = sql_file.stem
            if version in existing:
                continue
            script = sql_file.read_text(encoding="utf-8")
            with conn:
                conn.executescript(script)
                conn.execute(
                    "INSERT INTO schema_migrations (version, filename, applied_at) VALUES (?, ?, ?)",
                    (version, sql_file.name, utc_now_iso()),
                )
            applied_now.append(version)
        return applied_now
    finally:
        conn.close()


def get_applied_migrations(db_path: Path | None = None) -> list[dict[str, str]]:
    """List applied database schema migrations."""
    conn = get_connection(db_path)
    try:
        rows = conn.execute(
            "SELECT version, filename, applied_at FROM schema_migrations ORDER BY version ASC"
        ).fetchall()
        return [dict(r) for r in rows]
    except sqlite3.OperationalError:
        return []
    finally:
        conn.close()
