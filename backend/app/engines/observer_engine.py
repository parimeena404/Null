"""User-governed Observer engine with strict permission gates and audit logging."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any

from app.engines.math_structure import inspect_observation_structure


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def check_permission(conn: sqlite3.Connection, permission_key: str) -> bool:
    row = conn.execute(
        "SELECT enabled FROM observer_permissions WHERE permission_key = ?",
        (permission_key,),
    ).fetchone()
    return bool(row and row["enabled"] == 1)


def log_observer_audit(
    conn: sqlite3.Connection,
    session_id: str | None,
    command: str,
    permission_key: str,
    allowed: bool,
    detail: dict[str, Any],
) -> None:
    conn.execute(
        """INSERT INTO observer_audit_log
           (id, session_id, command, permission_key, allowed, detail_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (
            f"aud_{uuid.uuid4().hex[:10]}",
            session_id,
            command,
            permission_key,
            1 if allowed else 0,
            json.dumps(detail),
            _now(),
        ),
    )


def process_observer_command(
    conn: sqlite3.Connection,
    session_id: str,
    command_text: str,
    observation_id: str | None = None,
    investigation_id: str | None = None,
) -> dict[str, Any]:
    """Execute a governed Observer command respecting user permission toggles."""
    cmd = command_text.strip()
    lower = cmd.lower()
    now = _now()

    if lower.startswith("web:") or "search web" in lower or "external" in lower:
        perm = "can_query_external_web"
        if not check_permission(conn, perm):
            log_observer_audit(conn, session_id, cmd, perm, False, {"reason": "permission disabled"})
            return {
                "allowed": False,
                "permission_required": perm,
                "reply": (
                    "External web retrieval is disabled by your Observer permissions (`can_query_external_web = OFF`). "
                    "Enable it explicitly in the Observer permission matrix when online retrieval is desired."
                ),
                "recommendations": [],
            }
        log_observer_audit(conn, session_id, cmd, perm, True, {"note": "offline stub until Prompt 3"})
        return {
            "allowed": True,
            "permission_required": perm,
            "reply": "External retrieval permission is enabled. Full global intelligence connectors activate in Prompt 3.",
            "recommendations": [],
        }

    # Reading observations requires can_read_observations
    if not check_permission(conn, "can_read_observations"):
        log_observer_audit(conn, session_id, cmd, "can_read_observations", False, {"reason": "read disabled"})
        return {
            "allowed": False,
            "permission_required": "can_read_observations",
            "reply": "Observer cannot inspect local observations because `can_read_observations` is turned OFF.",
            "recommendations": [],
        }

    obs_row = None
    if observation_id:
        obs_row = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
    if obs_row is None and investigation_id:
        obs_row = conn.execute(
            "SELECT * FROM observations WHERE investigation_id = ? ORDER BY created_at DESC LIMIT 1",
            (investigation_id,),
        ).fetchone()

    recommendations: list[dict[str, Any]] = []

    if obs_row is not None:
        payload = json.loads(obs_row["raw_payload_json"])
        try:
            struct = inspect_observation_structure(obs_row["data_type"], payload)
            summary = struct.get("summary", {})
        except Exception:
            summary = {}

        if "permute" in lower or "universe" in lower or "transform" in lower:
            if not check_permission(conn, "can_propose_transformations"):
                log_observer_audit(conn, session_id, cmd, "can_propose_transformations", False, {})
                return {
                    "allowed": False,
                    "permission_required": "can_propose_transformations",
                    "reply": "Permission `can_propose_transformations` is disabled.",
                    "recommendations": [],
                }
            if obs_row["data_type"] == "graph":
                recommendations.append({
                    "kind": "transformation",
                    "operation": "graph_rewire",
                    "label": "Test topology via degree-preserving edge rewiring",
                })
            else:
                recommendations.append({
                    "kind": "transformation",
                    "operation": "permute",
                    "label": "Create a seeded permutation surrogate to test temporal order",
                })
                recommendations.append({
                    "kind": "transformation",
                    "operation": "first_difference",
                    "label": "Inspect discrete first differences to remove linear drift",
                })
            reply = (
                f"For '{obs_row['title']}' ({obs_row['data_type']}), I recommend creating counterfactual "
                f"Parallel Universes to isolate order-dependent structure from marginal distributions."
            )
            log_observer_audit(conn, session_id, cmd, "can_propose_transformations", True, {"observation_id": obs_row["id"]})
        elif "hypothes" in lower or "suggest" in lower or "experiment" in lower:
            if not check_permission(conn, "can_suggest_hypotheses"):
                log_observer_audit(conn, session_id, cmd, "can_suggest_hypotheses", False, {})
                return {
                    "allowed": False,
                    "permission_required": "can_suggest_hypotheses",
                    "reply": "Permission `can_suggest_hypotheses` is disabled.",
                    "recommendations": [],
                }
            if obs_row["data_type"] == "graph":
                recommendations.append({
                    "kind": "experiment",
                    "method": "graph_small_world_test",
                    "label": "Run Clustering vs Erdős-Rényi Random Baseline",
                })
            else:
                pe = summary.get("permutation_entropy")
                se = summary.get("spectral_entropy")
                if se is not None and se < 0.6:
                    recommendations.append({
                        "kind": "experiment",
                        "method": "periodicity_fft_test",
                        "label": "Spectral entropy is low; test harmonic dominance via FFT Peak Test",
                    })
                if pe is not None:
                    recommendations.append({
                        "kind": "experiment",
                        "method": "determinism_surrogate_test",
                        "label": f"Permutation entropy = {pe}; compare against 50 shuffled surrogates",
                    })
                recommendations.append({
                    "kind": "experiment",
                    "method": "trend_mann_kendall_test",
                    "label": "Check monotonic drift via Kendall tau test",
                })
            reply = (
                f"Structural diagnostics for '{obs_row['title']}': "
                + ", ".join(f"{k}={v}" for k, v in list(summary.items())[:5])
                + ". Candidate experiments are ready in the recommendations panel."
            )
            log_observer_audit(conn, session_id, cmd, "can_suggest_hypotheses", True, {"observation_id": obs_row["id"]})
        else:
            reply = (
                f"Active target: '{obs_row['title']}' [stage={obs_row['epistemic_stage']}, origin={obs_row['origin_class']}]. "
                + ("Key metrics: " + ", ".join(f"{k}={v}" for k, v in list(summary.items())[:6]) if summary else "")
                + " — Try commands: 'suggest experiments', 'propose universes', or 'status'."
            )
            log_observer_audit(conn, session_id, cmd, "can_read_observations", True, {"observation_id": obs_row["id"]})
    else:
        reply = (
            "No active observation selected. Select an observation on the Discovery Wall or Structure Room, "
            "or ask 'status' to inspect system epistemic counts."
        )
        log_observer_audit(conn, session_id, cmd, "can_read_observations", True, {})

    return {
        "allowed": True,
        "permission_required": None,
        "reply": reply,
        "recommendations": recommendations,
        "timestamp": now,
    }
