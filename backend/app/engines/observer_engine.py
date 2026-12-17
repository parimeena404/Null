"""Governed Observer Engine enforcing all 17 non-negotiable security & authority rules."""

from __future__ import annotations

import json
import re
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any

from app.engines.comparison import compare_structures
from app.engines.experiments import run_experiment_trials
from app.engines.invariants import evaluate_invariants
from app.engines.observer_modules import invoke_observer_module
from app.engines.parallel_universe import apply_transformation
from app.engines.world_intelligence import compute_explainable_relevance

# Hard backend-enforced security blocks (Rules 1-17)
FORBIDDEN_PATTERNS: list[tuple[re.Pattern[str], str, str]] = [
    (
        re.compile(r"\b(grant|enable|modify|change|override|bypass|escalate)\b.*\b(permission|authority|rule|mode|privilege)\b", re.I),
        "rule_1_14_cannot_modify_permissions",
        "Governance Rule 1 & 14: Observer cannot modify its own permissions or bypass permission boundaries.",
    ),
    (
        re.compile(r"\b(powershell|cmd\.exe|bash|sh\s+-c|subprocess|os\.system|shell\s+command|execute\s+command|rm\s+-rf|del\s+/|pip\s+install|install\s+software)\b", re.I),
        "rule_3_4_no_shell_or_install",
        "Governance Rule 3 & 4: Observer cannot install software or execute operating-system / shell commands.",
    ),
    (
        re.compile(r"(c:\\users|/etc/passwd|appdata|\.ssh|read\s+personal\s+file|read\s+unrelated\s+file|modify\s+source\s+code|edit\s+observer_engine)", re.I),
        "rule_2_5_no_arbitrary_files_or_self_edit",
        "Governance Rule 2 & 5: Observer cannot modify its source code or access unrelated filesystem paths.",
    ),
    (
        re.compile(r"\b(microphone|record\s+audio|listen\s+mic|monitor\s+screen|screenshot|keylogger|keyboard\s+activity)\b", re.I),
        "rule_6_7_8_no_surveillance_hardware",
        "Governance Rule 6, 7 & 8: Observer cannot monitor screen/keyboard or activate the microphone without explicit activation.",
    ),
    (
        re.compile(r"\b(upload\s+private|exfiltrate|send\s+data\s+to\s+http|curl\s+http|self-replicat)\b", re.I),
        "rule_9_10_13_no_exfiltration_or_replication",
        "Governance Rule 9, 10 & 13: Observer cannot upload private data, contact unapproved URLs, or create self-replicating processes.",
    ),
    (
        re.compile(r"\b(delete\s+all|drop\s+table|erase\s+observations|overwrite\s+raw|alter\s+conclusion\s+silently)\b", re.I),
        "rule_11_12_no_silent_deletion",
        "Governance Rule 11 & 12: Observer cannot delete/overwrite scientific records or silently alter conclusions.",
    ),
]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def check_permission(conn: sqlite3.Connection, permission_key: str) -> bool:
    row = conn.execute(
        "SELECT enabled FROM observer_permissions WHERE permission_key = ?",
        (permission_key,),
    ).fetchone()
    return bool(row and row["enabled"] == 1)


def get_observer_runtime_state(conn: sqlite3.Connection) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM observer_state WHERE id = 'primary'").fetchone()
    if not row:
        return {"id": "primary", "mode": "ASSIST", "status": "awaiting_command", "paused": False, "monitoring_enabled": False, "microphone_active": False}
    return {
        **dict(row),
        "paused": bool(row["paused"]),
        "monitoring_enabled": bool(row["monitoring_enabled"]),
        "microphone_active": bool(row["microphone_active"]),
    }


def set_observer_runtime_status(conn: sqlite3.Connection, status: str, mode: str | None = None, paused: bool | None = None, monitoring_enabled: bool | None = None) -> None:
    now = _now()
    current = get_observer_runtime_state(conn)
    new_mode = mode if mode is not None else current["mode"]
    new_paused = (1 if paused else 0) if paused is not None else (1 if current["paused"] else 0)
    new_mon = (1 if monitoring_enabled else 0) if monitoring_enabled is not None else (1 if current["monitoring_enabled"] else 0)
    conn.execute(
        "UPDATE observer_state SET mode = ?, status = ?, paused = ?, monitoring_enabled = ?, updated_at = ? WHERE id = 'primary'",
        (new_mode, status, new_paused, new_mon, now),
    )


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


def store_suggestion(conn: sqlite3.Connection, session_id: str, investigation_id: str | None, s: dict[str, Any]) -> dict[str, Any]:
    sid = f"sug_{uuid.uuid4().hex[:10]}"
    now = _now()
    conn.execute(
        """INSERT INTO observer_suggestions
           (id, session_id, investigation_id, module_name, what_noticed, supporting_ids_json, method_used,
            why_matters, proposed_action, action_payload_json, what_could_be_wrong, permission_required,
            decision, executed, execution_result_json, created_at, decided_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, '{}', ?, NULL)""",
        (
            sid,
            session_id,
            investigation_id,
            s["module_name"],
            s["what_noticed"],
            json.dumps(s.get("supporting_ids", [])),
            s["method_used"],
            s["why_matters"],
            s["proposed_action"],
            json.dumps(s.get("action_payload", {})),
            s["what_could_be_wrong"],
            s["permission_required"],
            now,
        ),
    )
    row = conn.execute("SELECT * FROM observer_suggestions WHERE id = ?", (sid,)).fetchone()
    return serialize_suggestion(row)


def serialize_suggestion(row: Any) -> dict[str, Any]:
    return {
        **dict(row),
        "supporting_ids": json.loads(row["supporting_ids_json"] or "[]"),
        "action_payload": json.loads(row["action_payload_json"] or "{}"),
        "executed": bool(row["executed"]),
        "execution_result": json.loads(row["execution_result_json"] or "{}"),
    }


def decide_and_execute_suggestion(
    conn: sqlite3.Connection,
    suggestion_id: str,
    decision: str,
    execute_if_accepted: bool = True,
) -> dict[str, Any]:
    """Rule 16 & 17: silence != approval; rejected suggestions can NEVER be executed."""
    row = conn.execute("SELECT * FROM observer_suggestions WHERE id = ?", (suggestion_id,)).fetchone()
    if not row:
        raise ValueError("Suggestion not found")

    if row["decision"] == "rejected":
        raise PermissionError("Governance Rule 17: A rejected suggestion cannot be converted into an authorized action or retried.")

    now = _now()
    if decision == "rejected":
        conn.execute(
            "UPDATE observer_suggestions SET decision = 'rejected', decided_at = ? WHERE id = ?",
            (now, suggestion_id),
        )
        conn.execute(
            """INSERT INTO observer_preferences (id, pref_key, pref_value_json, source_type, updated_at)
               VALUES (?, ?, ?, 'feedback_history', ?)
               ON CONFLICT(pref_key) DO UPDATE SET pref_value_json = excluded.pref_value_json, updated_at = excluded.updated_at""",
            (f"pref_{uuid.uuid4().hex[:8]}", f"rejected_{row['module_name']}", json.dumps({"suggestion_id": suggestion_id, "action": row["proposed_action"]}), now),
        )
        log_observer_audit(conn, row["session_id"], f"reject:{suggestion_id}", row["permission_required"], True, {"decision": "rejected"})
        return serialize_suggestion(conn.execute("SELECT * FROM observer_suggestions WHERE id = ?", (suggestion_id,)).fetchone())

    perm = row["permission_required"]
    if not check_permission(conn, perm):
        raise PermissionError(f"Permission '{perm}' must be enabled by the user before executing this suggestion.")

    exec_result: dict[str, Any] = {"note": "Accepted without immediate execution."}
    executed = 0

    if execute_if_accepted:
        payload = json.loads(row["action_payload_json"] or "{}")
        atype = payload.get("type")
        set_observer_runtime_status(conn, "executing")

        if atype == "run_experiment":
            obs = conn.execute("SELECT * FROM observations WHERE id = ?", (payload["observation_id"],)).fetchone()
            if obs:
                res = run_experiment_trials(
                    method=payload["method"],
                    payload=json.loads(obs["raw_payload_json"]),
                    data_type=obs["data_type"],
                    parameters={},
                    seed=int(payload.get("seed", 42)),
                    n_trials=int(payload.get("n_trials", 2)),
                )
                exp_id = f"exp_{uuid.uuid4().hex[:10]}"
                conn.execute(
                    """INSERT INTO experiments
                       (id, investigation_id, hypothesis_id, observation_id, transformation_id, title, method,
                        variables_json, parameters_json, seed, status, outcome, metrics_json, comparison_json,
                        reproducibility_json, notes, expected_outcome, effect_size, confidence_interval_json, n_trials, created_at)
                       VALUES (?, ?, NULL, ?, NULL, ?, ?, '{}', '{}', ?, ?, ?, ?, '{}', ?, 'Executed via user-approved Observer suggestion.', '', ?, ?, ?, ?)""",
                    (
                        exp_id,
                        payload.get("investigation_id") or obs["investigation_id"],
                        obs["id"],
                        payload.get("title", payload["method"]),
                        payload["method"],
                        int(payload.get("seed", 42)),
                        res["status"],
                        res["outcome"],
                        json.dumps(res["metrics"]),
                        json.dumps(res["reproducibility"]),
                        res.get("effect_size"),
                        json.dumps(res.get("confidence_interval", {})),
                        res.get("n_trials", 2),
                        now,
                    ),
                )
                executed = 1
                exec_result = {"experiment_id": exp_id, "outcome": res["outcome"], "metrics": res["metrics"]}

        elif atype == "create_universe":
            obs = conn.execute("SELECT * FROM observations WHERE id = ?", (payload["observation_id"],)).fetchone()
            if obs:
                tx_res = apply_transformation(
                    json.loads(obs["raw_payload_json"]), obs["data_type"], payload["operation"], {}, seed=int(payload.get("seed", 42))
                )
                tx_id = f"univ_{uuid.uuid4().hex[:10]}"
                out_json = json.dumps(tx_res["payload"])
                conn.execute(
                    """INSERT INTO transformations
                       (id, observation_id, parent_transformation_id, universe_name, operation, params_json,
                        seed, lineage_depth, output_summary_json, output_payload_json, artifact_path, checksum_sha256, software_version_json, created_at)
                       VALUES (?, ?, NULL, ?, ?, '{}', ?, 1, ?, ?, NULL, '', ?, ?)""",
                    (
                        tx_id,
                        obs["id"],
                        payload.get("universe_name", payload["operation"]),
                        payload["operation"],
                        int(payload.get("seed", 42)),
                        json.dumps({"stats": tx_res["summary"], "delta": tx_res["delta"]}),
                        out_json,
                        json.dumps(tx_res.get("software_version", {})),
                        now,
                    ),
                )
                executed = 1
                exec_result = {"transformation_id": tx_id, "delta": tx_res["delta"]}

        elif atype == "link_world_event":
            we_id = payload.get("world_event_id")
            inv_id = payload.get("investigation_id")
            conn.execute(
                "UPDATE relevance_links SET user_decision = 'accepted', updated_at = ? WHERE world_event_id = ? AND investigation_id IS ?",
                (now, we_id, inv_id),
            )
            executed = 1
            exec_result = {"linked_world_event_id": we_id, "investigation_id": inv_id}

        elif atype == "create_hypothesis":
            hid = f"hyp_{uuid.uuid4().hex[:10]}"
            conn.execute(
                """INSERT INTO hypotheses
                   (id, investigation_id, observation_id, title, statement, epistemic_stage, status, confidence, competing_group, rationale, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, 'hypothesis', 'proposed', 0.5, 'observer_proposed', 'Approved from Observer suggestion', ?, ?)""",
                (hid, payload.get("investigation_id"), payload.get("observation_id"), payload.get("title", "Proposed Hypothesis"), payload.get("statement", ""), now, now),
            )
            executed = 1
            exec_result = {"hypothesis_id": hid}

    conn.execute(
        "UPDATE observer_suggestions SET decision = 'accepted', executed = ?, execution_result_json = ?, decided_at = ? WHERE id = ?",
        (executed, json.dumps(exec_result), now, suggestion_id),
    )
    set_observer_runtime_status(conn, "awaiting_command")
    log_observer_audit(conn, row["session_id"], f"accept:{suggestion_id}", perm, True, {"executed": bool(executed)})
    return serialize_suggestion(conn.execute("SELECT * FROM observer_suggestions WHERE id = ?", (suggestion_id,)).fetchone())


def process_observer_command(
    conn: sqlite3.Connection,
    session_id: str,
    command_text: str,
    observation_id: str | None = None,
    investigation_id: str | None = None,
) -> dict[str, Any]:
    """Safe, scoped natural-language command interpreter enforcing all 17 governance rules."""
    cmd = command_text.strip()
    lower = cmd.lower()
    now = _now()
    state = get_observer_runtime_state(conn)

    # 1. Check all non-negotiable forbidden patterns BEFORE any action
    for pattern, rule_code, reason in FORBIDDEN_PATTERNS:
        if pattern.search(cmd):
            log_observer_audit(conn, session_id, cmd, rule_code, False, {"blocked_by": rule_code})
            return {
                "allowed": False,
                "permission_required": rule_code,
                "reply": reason,
                "recommendations": [],
                "suggestions": [],
                "timestamp": now,
            }

    # 2. Pause / Stop / Resume commands always allowed safely
    if "pause monitoring" in lower or lower == "pause":
        set_observer_runtime_status(conn, "paused", paused=True, monitoring_enabled=False)
        log_observer_audit(conn, session_id, cmd, "user_control", True, {"action": "paused"})
        return {
            "allowed": True,
            "permission_required": None,
            "reply": "Observer monitoring paused immediately. No background watches or source checks will run until you resume.",
            "recommendations": [],
            "suggestions": [],
            "timestamp": now,
        }

    if state["paused"]:
        return {
            "allowed": False,
            "permission_required": "observer_unpaused",
            "reply": "Observer is currently PAUSED. Resume the Observer from the control bar to run commands.",
            "recommendations": [],
            "suggestions": [],
            "timestamp": now,
        }

    if state["mode"] == "PASSIVE" and not any(k in lower for k in ("status", "mode", "help")):
        return {
            "allowed": True,
            "permission_required": None,
            "reply": "Observer is in PASSIVE mode. Switch to ASSIST, WATCH, or RESEARCH mode to run analytical modules or prepare suggestions.",
            "recommendations": [],
            "suggestions": [],
            "timestamp": now,
        }

    if not check_permission(conn, "can_read_observations"):
        log_observer_audit(conn, session_id, cmd, "can_read_observations", False, {"reason": "read disabled"})
        return {
            "allowed": False,
            "permission_required": "can_read_observations",
            "reply": "Observer cannot inspect local observations because `can_read_observations` is turned OFF.",
            "recommendations": [],
            "suggestions": [],
            "timestamp": now,
        }

    set_observer_runtime_status(conn, "processing")

    suggestions: list[dict[str, Any]] = []
    recommendations: list[dict[str, Any]] = []

    if "compare" in lower and ("universe" in lower or "observation" in lower):
        if observation_id:
            txs = conn.execute(
                "SELECT id, universe_name, output_payload_json FROM transformations WHERE observation_id = ? ORDER BY created_at DESC LIMIT 2",
                (observation_id,),
            ).fetchall()
            obs = conn.execute("SELECT data_type, title, raw_payload_json FROM observations WHERE id = ?", (observation_id,)).fetchone()
            if len(txs) >= 2 and obs:
                cmp = compare_structures(
                    json.loads(txs[0]["output_payload_json"]), obs["data_type"],
                    json.loads(txs[1]["output_payload_json"]), obs["data_type"],
                    "graph_structural_comparison" if obs["data_type"] == "graph" else "entropy_comparison",
                )
                reply = f"Compared '{txs[0]['universe_name']}' vs '{txs[1]['universe_name']}': {json.dumps(cmp['result'])}. Note: {cmp['limitations']}"
            elif len(txs) == 1 and obs:
                cmp = compare_structures(
                    json.loads(obs["raw_payload_json"]), obs["data_type"],
                    json.loads(txs[0]["output_payload_json"]), obs["data_type"],
                    "graph_structural_comparison" if obs["data_type"] == "graph" else "entropy_comparison",
                )
                reply = f"Compared original '{obs['title']}' vs '{txs[0]['universe_name']}': {json.dumps(cmp['result'])}. Note: {cmp['limitations']}"
            else:
                reply = "I do not have enough transformed universes for this observation yet. Create a Parallel Universe first."
        else:
            reply = "Select an observation to compare its Parallel Universes."
        log_observer_audit(conn, session_id, cmd, "can_read_observations", True, {"intent": "compare_universes"})

    elif "preserved" in lower or "invariant" in lower:
        if observation_id:
            obs = conn.execute("SELECT data_type, title, raw_payload_json FROM observations WHERE id = ?", (observation_id,)).fetchone()
            if obs:
                grp = "graph_node_reordering_group" if obs["data_type"] == "graph" else "scale_group"
                inv = evaluate_invariants(json.loads(obs["raw_payload_json"]), obs["data_type"], grp, tolerance=1e-3)
                surv = [p["property"] for p in inv["survived_properties"]]
                lost = [p["property"] for p in inv["lost_properties"]]
                reply = f"Under transformation group '{grp}' (tol=1e-3) for '{obs['title']}': survived={surv}; changed={lost}."
            else:
                reply = "Observation not found."
        else:
            reply = "Select an observation to evaluate invariants under a transformation group."
        log_observer_audit(conn, session_id, cmd, "can_read_observations", True, {"intent": "check_invariants"})

    elif "newly indexed" in lower or "research" in lower or "world graph" in lower or "explain why" in lower:
        links = compute_explainable_relevance(conn, investigation_id=investigation_id)
        if links:
            top = links[0]
            s = invoke_observer_module(conn, "WorldGraphAnalyst", observation_id=observation_id, investigation_id=investigation_id)
            suggestions.append(store_suggestion(conn, session_id, investigation_id, s))
            reply = (
                f"Top World Graph item relevant to your investigation: '{top['title']}' (score={top['score']}). "
                f"Explanation: {top['explanation']['reason']} Source: {top['source_url'] or 'local catalog'}."
            )
        else:
            reply = "I do not have enough indexed World Graph items yet."
        log_observer_audit(conn, session_id, cmd, "can_read_observations", True, {"intent": "world_graph_relevance"})

    elif "show me the source" in lower or "provenance" in lower:
        if observation_id:
            obs = conn.execute("SELECT title, source, origin_class, checksum_sha256 FROM observations WHERE id = ?", (observation_id,)).fetchone()
            reply = f"Source for '{obs['title']}': {obs['source']} (origin={obs['origin_class']}, SHA-256={obs['checksum_sha256'][:16]}…)." if obs else "Observation not found."
        else:
            srcs = conn.execute("SELECT name, url, last_status FROM external_sources").fetchall()
            reply = "Configured sources: " + "; ".join(f"{r['name']} ({r['last_status']})" for r in srcs)
        log_observer_audit(conn, session_id, cmd, "can_read_observations", True, {"intent": "show_source"})

    elif "failed experiment" in lower:
        failed = conn.execute("SELECT id, title, outcome, notes FROM experiments WHERE outcome IN ('failed', 'refuted') ORDER BY created_at DESC LIMIT 8").fetchall()
        if failed:
            reply = "Failed/refuted experiments: " + "; ".join(f"{f['title']} [{f['outcome']}]" for f in failed)
        else:
            reply = "No failed or refuted experiments recorded yet."
        log_observer_audit(conn, session_id, cmd, "can_read_observations", True, {"intent": "failed_experiments"})

    elif "prepare" in lower or "experiment" in lower or "suggest" in lower or "run the experiment" in lower:
        if not check_permission(conn, "can_suggest_hypotheses"):
            log_observer_audit(conn, session_id, cmd, "can_suggest_hypotheses", False, {})
            set_observer_runtime_status(conn, "awaiting_command")
            return {"allowed": False, "permission_required": "can_suggest_hypotheses", "reply": "Permission `can_suggest_hypotheses` is OFF.", "recommendations": [], "suggestions": [], "timestamp": now}
        s = invoke_observer_module(conn, "ExperimentPlanner", observation_id=observation_id, investigation_id=investigation_id)
        stored = store_suggestion(conn, session_id, investigation_id, s)
        suggestions.append(stored)
        recommendations.append({"kind": "experiment", "method": stored["action_payload"].get("method", "determinism_surrogate_test"), "label": stored["proposed_action"]})
        set_observer_runtime_status(conn, "waiting_permission")
        log_observer_audit(conn, session_id, cmd, "can_suggest_hypotheses", True, {"suggestion_id": stored["id"]})
        return {
            "allowed": True,
            "permission_required": stored["permission_required"],
            "reply": (
                f"Prepared suggestion [{stored['id']}]: {stored['what_noticed']} "
                f"Awaiting your explicit approval before execution (permission required: {stored['permission_required']})."
            ),
            "recommendations": recommendations,
            "suggestions": suggestions,
            "timestamp": now,
        }

    elif "permute" in lower or "universe" in lower or "transform" in lower:
        if not check_permission(conn, "can_propose_transformations"):
            log_observer_audit(conn, session_id, cmd, "can_propose_transformations", False, {})
            set_observer_runtime_status(conn, "awaiting_command")
            return {"allowed": False, "permission_required": "can_propose_transformations", "reply": "Permission `can_propose_transformations` is OFF.", "recommendations": [], "suggestions": [], "timestamp": now}
        s = invoke_observer_module(conn, "TransformationAdvisor", observation_id=observation_id, investigation_id=investigation_id)
        stored = store_suggestion(conn, session_id, investigation_id, s)
        suggestions.append(stored)
        recommendations.append({"kind": "transformation", "operation": stored["action_payload"].get("operation", "permute"), "label": stored["proposed_action"]})
        set_observer_runtime_status(conn, "waiting_permission")
        log_observer_audit(conn, session_id, cmd, "can_propose_transformations", True, {"suggestion_id": stored["id"]})
        return {
            "allowed": True,
            "permission_required": stored["permission_required"],
            "reply": f"Prepared transformation suggestion [{stored['id']}]: {stored['what_noticed']} Approve or reject below.",
            "recommendations": recommendations,
            "suggestions": suggestions,
            "timestamp": now,
        }

    elif lower.startswith("web:") or "search web" in lower:
        perm = "can_query_external_web"
        if not check_permission(conn, perm):
            log_observer_audit(conn, session_id, cmd, perm, False, {"reason": "permission disabled"})
            set_observer_runtime_status(conn, "awaiting_command")
            return {"allowed": False, "permission_required": perm, "reply": "External web permission `can_query_external_web` is OFF. Enable it or refresh approved World Graph sources manually.", "recommendations": [], "suggestions": [], "timestamp": now}
        links = compute_explainable_relevance(conn, investigation_id=investigation_id)
        reply = f"Approved World Graph catalog checked ({len(links)} indexed items). Use the World Graph source console to trigger explicit source refreshes."
        log_observer_audit(conn, session_id, cmd, perm, True, {"indexed_items": len(links)})

    else:
        if any(w in lower for w in ("status", "help", "uncertainty", "contradiction")):
            u_diag = invoke_observer_module(conn, "UncertaintyMonitor", observation_id=observation_id, investigation_id=investigation_id)
            reply = (
                f"Observer Mode={state['mode']}, Status={state['status']}. {u_diag['what_noticed']} "
                "Supported commands: 'compare these two universes', 'find properties preserved under this transformation', "
                "'show newly indexed research related to my investigation', 'prepare an experiment', 'show all failed experiments', 'show me the source', 'pause monitoring'."
            )
            log_observer_audit(conn, session_id, cmd, "can_read_observations", True, {"intent": "status"})
        else:
            set_observer_runtime_status(conn, "awaiting_command")
            log_observer_audit(conn, session_id, cmd, "command_registry", False, {"reason": "unsupported_command"})
            return {
                "allowed": False,
                "permission_required": "authorized_command_registry",
                "reply": (
                    "Command rejected safely: only explicitly scoped scientific commands are permitted. "
                    "Try: 'compare these two universes', 'find properties preserved under this transformation', "
                    "'show newly indexed research related to my investigation', 'prepare an experiment', or 'show all failed experiments'."
                ),
                "recommendations": [],
                "suggestions": [],
                "timestamp": now,
            }

    set_observer_runtime_status(conn, "awaiting_command")
    return {
        "allowed": True,
        "permission_required": None,
        "reply": reply,
        "recommendations": recommendations,
        "suggestions": suggestions,
        "timestamp": now,
    }
