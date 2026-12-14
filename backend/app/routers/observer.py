"""Observer research companion endpoints: sessions, permissions, commands, and audit log."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.connection import db_transaction, get_connection
from app.engines.observer_engine import process_observer_command
from app.schemas import ObserverCommandRequest, PermissionToggleRequest

router = APIRouter(prefix="/observer", tags=["observer"])


@router.get("/state")
def get_observer_state() -> dict[str, Any]:
    conn = get_connection()
    try:
        perms = [
            {**dict(r), "enabled": bool(r["enabled"])}
            for r in conn.execute("SELECT * FROM observer_permissions ORDER BY permission_key ASC").fetchall()
        ]
        sessions = [
            {
                **dict(r),
                "messages": json.loads(r["messages_json"] or "[]"),
                "recommendations": json.loads(r["recommendations_json"] or "[]"),
            }
            for r in conn.execute("SELECT * FROM observer_sessions ORDER BY updated_at DESC").fetchall()
        ]
        audit = [
            {**dict(r), "allowed": bool(r["allowed"]), "detail": json.loads(r["detail_json"] or "{}")}
            for r in conn.execute("SELECT * FROM observer_audit_log ORDER BY created_at DESC LIMIT 30").fetchall()
        ]
        return {"permissions": perms, "sessions": sessions, "audit_log": audit}
    finally:
        conn.close()


@router.put("/permissions/{permission_key}")
def toggle_permission(permission_key: str, body: PermissionToggleRequest) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with db_transaction() as conn:
        row = conn.execute(
            "SELECT * FROM observer_permissions WHERE permission_key = ?", (permission_key,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Unknown permission key")
        conn.execute(
            "UPDATE observer_permissions SET enabled = ?, updated_at = ? WHERE permission_key = ?",
            (1 if body.enabled else 0, now, permission_key),
        )
        return {"permission_key": permission_key, "enabled": body.enabled, "updated_at": now}


@router.post("/command")
def run_observer_command(body: ObserverCommandRequest) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with db_transaction() as conn:
        session = conn.execute(
            "SELECT * FROM observer_sessions WHERE id = ?", (body.session_id,)
        ).fetchone()
        if not session:
            raise HTTPException(status_code=404, detail="Observer session not found")

        result = process_observer_command(
            conn=conn,
            session_id=body.session_id,
            command_text=body.command,
            observation_id=body.observation_id,
            investigation_id=body.investigation_id,
        )

        messages = json.loads(session["messages_json"] or "[]")
        messages.append({"role": "user", "content": body.command, "timestamp": now})
        messages.append({"role": "observer", "content": result["reply"], "timestamp": now})
        messages = messages[-60:]

        conn.execute(
            "UPDATE observer_sessions SET messages_json = ?, recommendations_json = ?, updated_at = ? WHERE id = ?",
            (json.dumps(messages), json.dumps(result["recommendations"]), now, body.session_id),
        )
        return {**result, "messages": messages}
