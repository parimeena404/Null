"""Database export, import, backup, restore, and integrity verification."""

from __future__ import annotations

import hashlib
import json
import shutil
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.config import ARTIFACTS_DIR, BACKUPS_DIR, DB_PATH, ensure_directories
from app.db.connection import get_connection
from app.db.migrate import apply_migrations

EXPORT_TABLES = [
    "profiles",
    "projects",
    "investigations",
    "external_sources",
    "datasets",
    "observations",
    "representations",
    "transformations",
    "hypotheses",
    "experiments",
    "discoveries",
    "discovery_branches",
    "relationships",
    "research_collections",
    "collection_items",
    "annotations",
    "app_settings",
    "observer_sessions",
    "observer_permissions",
    "observer_audit_log",
    "world_events",
    "structural_comparisons",
    "invariant_checks",
    "candidate_patterns",
    "whatif_simulations",
    "constellations",
    "constellation_members",
    "research_missions",
    "async_jobs",
    "topics",
    "world_entities",
    "world_event_entities",
    "extracted_claims",
    "source_retrieval_history",
    "global_pattern_candidates",
    "relevance_preferences",
    "relevance_links",
    "observer_state",
    "observer_suggestions",
    "observer_preferences",
]


def check_integrity(db_path: Path | None = None) -> dict[str, Any]:
    """Run SQLite PRAGMA integrity_check, foreign_key_check, and artifact checksum check."""
    target = db_path or DB_PATH
    conn = get_connection(target)
    try:
        integrity_rows = conn.execute("PRAGMA integrity_check;").fetchall()
        integrity_messages = [row[0] for row in integrity_rows]
        fk_rows = conn.execute("PRAGMA foreign_key_check;").fetchall()
        fk_violations = [dict(r) for r in fk_rows]

        # Check observation checksums for inline raw_payload_json
        obs_rows = conn.execute(
            "SELECT id, raw_payload_json, checksum_sha256, artifact_path FROM observations"
        ).fetchall()
        checksum_mismatches: list[str] = []
        missing_artifacts: list[str] = []
        for row in obs_rows:
            digest = hashlib.sha256(row["raw_payload_json"].encode("utf-8")).hexdigest()
            if digest != row["checksum_sha256"]:
                checksum_mismatches.append(row["id"])
            if row["artifact_path"]:
                art = Path(row["artifact_path"])
                if not art.is_absolute():
                    art = ARTIFACTS_DIR / art
                if not art.exists():
                    missing_artifacts.append(row["id"])

        healthy = (
            integrity_messages == ["ok"]
            and len(fk_violations) == 0
            and len(checksum_mismatches) == 0
            and len(missing_artifacts) == 0
        )
        return {
            "healthy": healthy,
            "sqlite_integrity": integrity_messages,
            "foreign_key_violations": fk_violations,
            "checksum_mismatches": checksum_mismatches,
            "missing_artifacts": missing_artifacts,
            "db_size_bytes": target.stat().st_size if target.exists() else 0,
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }
    finally:
        conn.close()


def create_sqlite_backup(label: str = "manual", db_path: Path | None = None) -> dict[str, Any]:
    """Create a consistent SQLite hot backup using sqlite3.Connection.backup."""
    ensure_directories()
    source_path = db_path or DB_PATH
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    safe_label = "".join(c for c in label if c.isalnum() or c in ("-", "_"))[:32] or "manual"
    backup_file = BACKUPS_DIR / f"null_backup_{stamp}_{safe_label}.db"

    src = get_connection(source_path)
    dst = sqlite3.connect(str(backup_file))
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()

    digest = hashlib.sha256(backup_file.read_bytes()).hexdigest()
    return {
        "backup_file": backup_file.name,
        "backup_path": str(backup_file),
        "size_bytes": backup_file.stat().st_size,
        "checksum_sha256": digest,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }


def list_backups() -> list[dict[str, Any]]:
    """List available SQLite backups in BACKUPS_DIR."""
    ensure_directories()
    items = []
    for path in sorted(BACKUPS_DIR.glob("null_backup_*.db"), reverse=True):
        stat = path.stat()
        items.append(
            {
                "backup_file": path.name,
                "size_bytes": stat.st_size,
                "modified_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
            }
        )
    return items


def restore_sqlite_backup(backup_file_name: str, db_path: Path | None = None) -> dict[str, Any]:
    """Restore a SQLite backup file after verifying its integrity."""
    ensure_directories()
    candidate = (BACKUPS_DIR / Path(backup_file_name).name).resolve()
    if not candidate.exists() or candidate.parent != BACKUPS_DIR.resolve():
        raise FileNotFoundError(f"Backup not found: {backup_file_name}")

    check = check_integrity(candidate)
    if not check["healthy"]:
        raise ValueError(f"Backup failed integrity check: {check}")

    target = db_path or DB_PATH
    pre_restore = create_sqlite_backup(label="pre_restore", db_path=target)
    shutil.copy2(candidate, target)
    apply_migrations(target)
    return {
        "restored_from": candidate.name,
        "pre_restore_backup": pre_restore["backup_file"],
        "restored_at": datetime.now(timezone.utc).isoformat(),
    }


def export_full_archive(db_path: Path | None = None) -> dict[str, Any]:
    """Export all database tables to a portable JSON archive."""
    conn = get_connection(db_path)
    try:
        tables: dict[str, list[dict[str, Any]]] = {}
        for table in EXPORT_TABLES:
            rows = conn.execute(f"SELECT * FROM {table}").fetchall()
            tables[table] = [dict(r) for r in rows]
        return {
            "schema_format": "project-null-archive-v1",
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "tables": tables,
        }
    finally:
        conn.close()


def import_full_archive(archive: dict[str, Any], replace_existing: bool = False, db_path: Path | None = None) -> dict[str, Any]:
    """Import a portable JSON archive inside a single atomic transaction."""
    if archive.get("schema_format") != "project-null-archive-v1" or "tables" not in archive:
        raise ValueError("Unsupported archive format; expected project-null-archive-v1")

    tables_data: dict[str, list[dict[str, Any]]] = archive["tables"]
    conn = get_connection(db_path)
    inserted_counts: dict[str, int] = {}
    try:
        with conn:
            if replace_existing:
                for table in reversed(EXPORT_TABLES):
                    conn.execute(f"DELETE FROM {table}")

            for table in EXPORT_TABLES:
                rows = tables_data.get(table, [])
                if not rows:
                    inserted_counts[table] = 0
                    continue
                valid_cols_info = conn.execute(f"PRAGMA table_info({table})").fetchall()
                valid_cols = {c["name"] for c in valid_cols_info}
                count = 0
                for row in rows:
                    cols = [c for c in row.keys() if c in valid_cols]
                    if not cols:
                        continue
                    placeholders = ", ".join(["?"] * len(cols))
                    col_list = ", ".join(cols)
                    verb = "INSERT OR REPLACE" if replace_existing else "INSERT OR IGNORE"
                    conn.execute(
                        f"{verb} INTO {table} ({col_list}) VALUES ({placeholders})",
                        [row[c] for c in cols],
                    )
                    count += 1
                inserted_counts[table] = count
        return {
            "imported_at": datetime.now(timezone.utc).isoformat(),
            "replace_existing": replace_existing,
            "counts": inserted_counts,
        }
    finally:
        conn.close()
