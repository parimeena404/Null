"""Observer research companion endpoints: 4 modes, 10 modules, permissions, memory separation, and approvals."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.connection import db_transaction, get_connection
from app.engines.observer_engine import (
    check_permission,
    decide_and_execute_suggestion,
    get_observer_runtime_state,
    log_observer_audit,
    process_observer_command,
    serialize_suggestion,
    set_observer_runtime_status,
    store_suggestion,
)
from app.engines.observer_modules import ALL_MODULES, invoke_observer_module
from app.schemas import (
    ObserverCommandRequest,
    ObserverModeRequest,
    ObserverPreferenceUpdate,
    ObserverSuggestionDecisionRequest,
    PermissionToggleRequest,
)

router = APIRouter(prefix="/observer", tags=["observer"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@router.get("/state")
def get_observer_state() -> dict[str, Any]:
    conn = get_connection()
    try:
        state = get_observer_runtime_state(conn)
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
        suggestions = [
            serialize_suggestion(r)
            for r in conn.execute("SELECT * FROM observer_suggestions ORDER BY created_at DESC LIMIT 25").fetchall()
        ]
        audit = [
            {**dict(r), "allowed": bool(r["allowed"]), "detail": json.loads(r["detail_json"] or "{}")}
            for r in conn.execute("SELECT * FROM observer_audit_log ORDER BY created_at DESC LIMIT 40").fetchall()
        ]
        preferences = [
            {**dict(r), "pref_value": json.loads(r["pref_value_json"] or "{}")}
            for r in conn.execute("SELECT * FROM observer_preferences ORDER BY updated_at DESC").fetchall()
        ]
        scientific_memory = {
            "observations_count": conn.execute("SELECT COUNT(*) FROM observations").fetchone()[0],
            "experiments_count": conn.execute("SELECT COUNT(*) FROM experiments").fetchone()[0],
            "discoveries_count": conn.execute("SELECT COUNT(*) FROM discoveries").fetchone()[0],
            "failed_experiments_count": conn.execute("SELECT COUNT(*) FROM experiments WHERE outcome IN ('failed', 'refuted')").fetchone()[0],
        }
        return {
            "state": state,
            "permissions": perms,
            "sessions": sessions,
            "suggestions": suggestions,
            "audit_log": audit,
            "preferences": preferences,
            "scientific_memory": scientific_memory,
            "modules": list(ALL_MODULES.keys()),
        }
    finally:
        conn.close()


@router.put("/mode")
def set_observer_mode(body: ObserverModeRequest) -> dict[str, Any]:
    with db_transaction() as conn:
        if body.mode == "WATCH" and not check_permission(conn, "can_watch_sources"):
            raise HTTPException(
                status_code=403,
                detail="Enable permission 'can_watch_sources' before entering WATCH mode.",
            )
        status = "watching" if body.mode == "WATCH" else ("idle" if body.mode == "PASSIVE" else "awaiting_command")
        mon = body.mode == "WATCH"
        set_observer_runtime_status(conn, status=status, mode=body.mode, paused=False, monitoring_enabled=mon)
        log_observer_audit(conn, "obsess_default", f"mode:{body.mode}", "user_control", True, {"mode": body.mode})
        return get_observer_runtime_state(conn)


@router.post("/pause")
def pause_observer() -> dict[str, Any]:
    with db_transaction() as conn:
        set_observer_runtime_status(conn, status="paused", paused=True, monitoring_enabled=False)
        log_observer_audit(conn, "obsess_default", "pause_monitoring", "user_control", True, {"paused": True})
        return get_observer_runtime_state(conn)


@router.post("/resume")
def resume_observer() -> dict[str, Any]:
    with db_transaction() as conn:
        st = get_observer_runtime_state(conn)
        next_status = "watching" if st["mode"] == "WATCH" else "awaiting_command"
        set_observer_runtime_status(conn, status=next_status, paused=False, monitoring_enabled=(st["mode"] == "WATCH"))
        log_observer_audit(conn, "obsess_default", "resume_observer", "user_control", True, {"paused": False})
        return get_observer_runtime_state(conn)


@router.post("/watch/run")
def run_watch_cycle(observation_id: str | None = None, investigation_id: str | None = None) -> dict[str, Any]:
    """Explicitly run a WATCH-mode cycle (never executes automatically when paused or not in WATCH/RESEARCH)."""
    with db_transaction() as conn:
        st = get_observer_runtime_state(conn)
        if st["paused"] or not st["monitoring_enabled"] or st["mode"] not in ("WATCH", "RESEARCH"):
            return {"ran": False, "reason": "Monitoring is paused or mode is not WATCH/RESEARCH.", "suggestions": []}
        if not check_permission(conn, "can_watch_sources"):
            return {"ran": False, "reason": "Permission can_watch_sources is OFF.", "suggestions": []}

        wg_sugg = invoke_observer_module(conn, "WorldGraphAnalyst", observation_id=observation_id, investigation_id=investigation_id)
        stored = store_suggestion(conn, "obsess_default", investigation_id, wg_sugg)
        log_observer_audit(conn, "obsess_default", "watch_cycle", "can_watch_sources", True, {"suggestion_id": stored["id"]})
        return {"ran": True, "suggestions": [stored]}


@router.post("/modules/{module_name}")
def trigger_observer_module(
    module_name: str,
    observation_id: str | None = None,
    investigation_id: str | None = None,
    save_suggestion: bool = True,
) -> dict[str, Any]:
    with db_transaction() as conn:
        st = get_observer_runtime_state(conn)
        if st["paused"]:
            raise HTTPException(status_code=403, detail="Observer is paused.")
        if not check_permission(conn, "can_read_observations"):
            raise HTTPException(status_code=403, detail="Permission 'can_read_observations' is OFF.")
        try:
            diag = invoke_observer_module(conn, module_name, observation_id=observation_id, investigation_id=investigation_id)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        stored = store_suggestion(conn, "obsess_default", investigation_id, diag) if save_suggestion else None
        log_observer_audit(conn, "obsess_default", f"module:{module_name}", diag["permission_required"], True, {"observation_id": observation_id})
        return {"diagnostic": diag, "suggestion": stored}


@router.post("/suggestions/{suggestion_id}/decision")
def decide_suggestion(suggestion_id: str, body: ObserverSuggestionDecisionRequest) -> dict[str, Any]:
    with db_transaction() as conn:
        try:
            return decide_and_execute_suggestion(
                conn,
                suggestion_id=suggestion_id,
                decision=body.decision,
                execute_if_accepted=body.execute_if_accepted,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.put("/permissions/{permission_key}")
def toggle_permission(permission_key: str, body: PermissionToggleRequest) -> dict[str, Any]:
    now = _now()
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
    now = _now()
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
            (json.dumps(messages), json.dumps(result.get("recommendations", [])), now, body.session_id),
        )
        return {**result, "messages": messages, "state": get_observer_runtime_state(conn)}


@router.put("/preferences")
def upsert_observer_preference(body: ObserverPreferenceUpdate) -> dict[str, Any]:
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO observer_preferences (id, pref_key, pref_value_json, source_type, updated_at)
               VALUES (?, ?, ?, 'explicit_user', ?)
               ON CONFLICT(pref_key) DO UPDATE SET pref_value_json = excluded.pref_value_json, source_type = 'explicit_user', updated_at = excluded.updated_at""",
            (f"pref_{uuid.uuid4().hex[:8]}", body.pref_key, json.dumps(body.pref_value), now),
        )
        return {"pref_key": body.pref_key, "pref_value": body.pref_value, "updated_at": now}


@router.get("/preferences/export")
def export_observer_preferences() -> dict[str, Any]:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM observer_preferences ORDER BY updated_at DESC").fetchall()
        return {
            "memory_type": "user_preference_memory_only",
            "exported_at": _now(),
            "preferences": [{**dict(r), "pref_value": json.loads(r["pref_value_json"] or "{}")} for r in rows],
        }
    finally:
        conn.close()


@router.delete("/preferences/{pref_key}")
def delete_observer_preference(pref_key: str) -> dict[str, Any]:
    with db_transaction() as conn:
        cur = conn.execute("DELETE FROM observer_preferences WHERE pref_key = ?", (pref_key,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Preference key not found")
        return {"deleted": pref_key}
