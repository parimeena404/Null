"""System health, hardware telemetry, settings, backups, and database integrity."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.backup import (
    check_integrity,
    create_sqlite_backup,
    export_full_archive,
    import_full_archive,
    list_backups,
    restore_sqlite_backup,
)
from app.db.connection import db_transaction, get_connection
from app.db.migrate import get_applied_migrations
from app.engines.hardware import detect_hardware_profile
from app.schemas import SettingUpdateRequest

router = APIRouter(prefix="/system", tags=["system"])


@router.get("/health")
def health_check() -> dict[str, Any]:
    conn = get_connection()
    try:
        counts = {
            "observations": conn.execute("SELECT COUNT(*) FROM observations").fetchone()[0],
            "transformations": conn.execute("SELECT COUNT(*) FROM transformations").fetchone()[0],
            "hypotheses": conn.execute("SELECT COUNT(*) FROM hypotheses").fetchone()[0],
            "experiments": conn.execute("SELECT COUNT(*) FROM experiments").fetchone()[0],
            "discoveries": conn.execute("SELECT COUNT(*) FROM discoveries").fetchone()[0],
            "world_events": conn.execute("SELECT COUNT(*) FROM world_events").fetchone()[0],
        }
        return {
            "status": "ok",
            "mode": "local_first_offline_capable",
            "counts": counts,
            "migrations": get_applied_migrations(),
        }
    finally:
        conn.close()


@router.get("/hardware")
def get_hardware_profile() -> dict[str, Any]:
    return detect_hardware_profile()


@router.get("/settings")
def list_settings() -> dict[str, Any]:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT key, value_json, updated_at FROM app_settings").fetchall()
        return {r["key"]: json.loads(r["value_json"]) for r in rows}
    finally:
        conn.close()


@router.put("/settings/{key}")
def update_setting(key: str, body: SettingUpdateRequest) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)
               ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at""",
            (key, json.dumps(body.value), now),
        )
    return {"key": key, "value": body.value, "updated_at": now}


@router.get("/integrity")
def database_integrity() -> dict[str, Any]:
    return check_integrity()


@router.get("/backups")
def get_backups() -> list[dict[str, Any]]:
    return list_backups()


@router.post("/backups")
def create_backup(label: str = "manual") -> dict[str, Any]:
    return create_sqlite_backup(label=label)


@router.post("/restore/{backup_file}")
def restore_backup(backup_file: str) -> dict[str, Any]:
    try:
        return restore_sqlite_backup(backup_file)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/export")
def export_archive() -> dict[str, Any]:
    return export_full_archive()


@router.post("/import")
def import_archive(payload: dict[str, Any], replace_existing: bool = False) -> dict[str, Any]:
    try:
        return import_full_archive(payload, replace_existing=replace_existing)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
