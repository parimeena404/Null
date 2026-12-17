"""FastAPI router for Prompt 02 Scientific Discovery Engine endpoints."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, BackgroundTasks, HTTPException

from app.db.connection import db_transaction, get_connection
from app.engines.comparison import COMPARISON_METHODS, compare_structures
from app.engines.constellations_engine import generate_candidate_constellations, list_constellations
from app.engines.converter import build_representations_bundle, inspect_pipeline_stages
from app.engines.discovery_engine import _serialize_candidate, scan_candidate_patterns
from app.engines.genome import build_discovery_genome
from app.engines.invariants import TRANSFORMATION_GROUPS, evaluate_invariants
from app.engines.missions_engine import generate_research_missions
from app.engines.qa_suite import run_scientific_qa_benchmark
from app.engines.temporal_engine import analyze_temporal_landscape
from app.engines.whatif_engine import run_whatif_simulation
from app.schemas import (
    CandidateStageUpdateRequest,
    ConstellationCreateRequest,
    InvariantCheckRequest,
    MissionActionRequest,
    StructuralCompareRequest,
    WhatIfSimulationRequest,
)

router = APIRouter(prefix="/engine", tags=["scientific_engine"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_target(conn: Any, target_type: str, target_id: str) -> tuple[dict[str, Any], str, str]:
    if target_type == "transformation":
        tx = conn.execute("SELECT * FROM transformations WHERE id = ?", (target_id,)).fetchone()
        if not tx:
            raise HTTPException(status_code=404, detail=f"Transformation not found: {target_id}")
        obs = conn.execute("SELECT data_type FROM observations WHERE id = ?", (tx["observation_id"],)).fetchone()
        return json.loads(tx["output_payload_json"]), obs["data_type"], tx["universe_name"]
    obs = conn.execute("SELECT * FROM observations WHERE id = ?", (target_id,)).fetchone()
    if not obs:
        raise HTTPException(status_code=404, detail=f"Observation not found: {target_id}")
    return json.loads(obs["raw_payload_json"]), obs["data_type"], obs["title"]


@router.get("/pipeline/{observation_id}")
def get_pipeline_stages(observation_id: str) -> dict[str, Any]:
    conn = get_connection()
    try:
        return inspect_pipeline_stages(conn, observation_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    finally:
        conn.close()


@router.get("/representations/{observation_id}")
def get_representations(observation_id: str) -> dict[str, Any]:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Observation not found")
        obs = {
            **dict(row),
            "raw_payload": json.loads(row["raw_payload_json"]),
        }
        return build_representations_bundle(obs)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        conn.close()


@router.get("/compare/methods")
def list_comparison_methods() -> list[dict[str, Any]]:
    return COMPARISON_METHODS


@router.get("/comparisons")
def list_saved_comparisons() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM structural_comparisons ORDER BY created_at DESC LIMIT 30").fetchall()
        return [
            {
                **dict(r),
                "parameters": json.loads(r["parameters_json"] or "{}"),
                "result": json.loads(r["result_json"] or "{}"),
                "sensitivity": json.loads(r["sensitivity_json"] or "{}"),
            }
            for r in rows
        ]
    finally:
        conn.close()


@router.post("/compare")
def run_structural_comparison(body: StructuralCompareRequest) -> dict[str, Any]:
    with db_transaction() as conn:
        left_payload, left_type, left_label = _load_target(conn, body.left_type, body.left_id)
        right_payload, right_type, right_label = _load_target(conn, body.right_type, body.right_id)
        try:
            comp = compare_structures(
                left_payload=left_payload,
                left_type=left_type,
                right_payload=right_payload,
                right_type=right_type,
                method=body.method,
                parameters=body.parameters,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        cid = f"cmp_{uuid.uuid4().hex[:10]}"
        now = _now()
        if body.save:
            conn.execute(
                """INSERT INTO structural_comparisons
                   (id, investigation_id, method, left_type, left_id, right_type, right_id,
                    parameters_json, result_json, interpretation, limitations, sensitivity_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    cid,
                    body.investigation_id,
                    body.method,
                    body.left_type,
                    body.left_id,
                    body.right_type,
                    body.right_id,
                    json.dumps(comp["parameters"]),
                    json.dumps(comp["result"]),
                    comp["interpretation"],
                    comp["limitations"],
                    json.dumps(comp["sensitivity"]),
                    now,
                ),
            )
        return {
            "id": cid,
            "left_label": left_label,
            "right_label": right_label,
            **comp,
            "created_at": now,
        }


@router.get("/invariants/groups")
def list_transformation_groups() -> list[dict[str, Any]]:
    return TRANSFORMATION_GROUPS


@router.get("/invariants/{observation_id}")
def list_invariant_checks(observation_id: str) -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM invariant_checks WHERE observation_id = ? ORDER BY created_at DESC LIMIT 20",
            (observation_id,),
        ).fetchall()
        return [
            {
                **dict(r),
                "survived_properties": json.loads(r["survived_properties_json"] or "[]"),
                "lost_properties": json.loads(r["lost_properties_json"] or "[]"),
                "deltas": json.loads(r["delta_json"] or "{}"),
            }
            for r in rows
        ]
    finally:
        conn.close()


@router.post("/invariants/check")
def check_invariants(body: InvariantCheckRequest) -> dict[str, Any]:
    with db_transaction() as conn:
        obs = conn.execute("SELECT * FROM observations WHERE id = ?", (body.observation_id,)).fetchone()
        if not obs:
            raise HTTPException(status_code=404, detail="Observation not found")
        raw_payload = json.loads(obs["raw_payload_json"])

        tx_payload = None
        group_name = body.transformation_group
        if body.transformation_id:
            tx = conn.execute("SELECT * FROM transformations WHERE id = ?", (body.transformation_id,)).fetchone()
            if not tx:
                raise HTTPException(status_code=404, detail="Transformation not found")
            tx_payload = json.loads(tx["output_payload_json"])
            group_name = f"universe:{tx['operation']}"

        try:
            res = evaluate_invariants(
                raw_payload=raw_payload,
                data_type=obs["data_type"],
                transformation_group=group_name,
                tolerance=body.tolerance,
                transformed_payload=tx_payload,
                params=body.params,
                seed=body.seed,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        inv_id = f"invchk_{uuid.uuid4().hex[:10]}"
        now = _now()
        conn.execute(
            """INSERT INTO invariant_checks
               (id, observation_id, transformation_id, transformation_group, tolerance,
                survived_properties_json, lost_properties_json, delta_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                inv_id,
                body.observation_id,
                body.transformation_id,
                res["transformation_group"],
                body.tolerance,
                json.dumps(res["survived_properties"]),
                json.dumps(res["lost_properties"]),
                json.dumps(res["deltas"]),
                now,
            ),
        )
        return {"id": inv_id, "observation_id": body.observation_id, **res, "created_at": now}


@router.get("/candidates")
def list_candidates(investigation_id: str | None = None) -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        if investigation_id:
            rows = conn.execute(
                "SELECT * FROM candidate_patterns WHERE investigation_id = ? OR investigation_id IS NULL ORDER BY updated_at DESC",
                (investigation_id,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM candidate_patterns ORDER BY updated_at DESC").fetchall()
        return [_serialize_candidate(r) for r in rows]
    finally:
        conn.close()


@router.post("/candidates/scan")
def run_candidate_scan(investigation_id: str | None = None, seed: int = 42) -> list[dict[str, Any]]:
    with db_transaction() as conn:
        return scan_candidate_patterns(conn, investigation_id=investigation_id, seed=seed)


@router.patch("/candidates/{candidate_id}")
def update_candidate_stage(candidate_id: str, body: CandidateStageUpdateRequest) -> dict[str, Any]:
    now = _now()
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM candidate_patterns WHERE id = ?", (candidate_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Candidate pattern not found")
        rep_inc = 1 if body.lifecycle_stage == "REPLICATED" else 0
        conn.execute(
            """UPDATE candidate_patterns
               SET lifecycle_stage = ?, replication_count = replication_count + ?, updated_at = ?
               WHERE id = ?""",
            (body.lifecycle_stage, rep_inc, now, candidate_id),
        )
        updated = conn.execute("SELECT * FROM candidate_patterns WHERE id = ?", (candidate_id,)).fetchone()
        return _serialize_candidate(updated)


@router.get("/genome/{discovery_id}")
def get_discovery_genome(discovery_id: str) -> dict[str, Any]:
    conn = get_connection()
    try:
        return build_discovery_genome(conn, discovery_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    finally:
        conn.close()


@router.get("/whatif/{observation_id}")
def list_whatif_simulations(observation_id: str) -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM whatif_simulations WHERE observation_id = ? ORDER BY created_at DESC LIMIT 20",
            (observation_id,),
        ).fetchall()
        return [
            {
                **dict(r),
                "is_simulation": True,
                "assumptions": json.loads(r["assumptions_json"] or "[]"),
                "parameters": json.loads(r["parameters_json"] or "{}"),
                "original_summary": json.loads(r["original_summary_json"] or "{}"),
                "simulated_summary": json.loads(r["simulated_summary_json"] or "{}"),
                "simulated_payload": json.loads(r["simulated_payload_json"] or "{}"),
                "uncertainty": json.loads(r["uncertainty_json"] or "{}"),
            }
            for r in rows
        ]
    finally:
        conn.close()


@router.post("/whatif")
def execute_whatif(body: WhatIfSimulationRequest) -> dict[str, Any]:
    with db_transaction() as conn:
        obs = conn.execute("SELECT * FROM observations WHERE id = ?", (body.observation_id,)).fetchone()
        if not obs:
            raise HTTPException(status_code=404, detail="Observation not found")
        payload = json.loads(obs["raw_payload_json"])
        try:
            sim = run_whatif_simulation(
                payload=payload,
                data_type=obs["data_type"],
                simulation_type=body.simulation_type,
                parameters=body.parameters,
                seed=body.seed,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        sid = f"sim_{uuid.uuid4().hex[:10]}"
        now = _now()
        conn.execute(
            """INSERT INTO whatif_simulations
               (id, observation_id, scenario_name, simulation_type, assumptions_json, parameters_json,
                original_summary_json, simulated_summary_json, simulated_payload_json, uncertainty_json, limitations, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                sid,
                body.observation_id,
                body.scenario_name,
                body.simulation_type,
                json.dumps(sim["assumptions"]),
                json.dumps(sim["parameters"]),
                json.dumps(sim["original_summary"]),
                json.dumps(sim["simulated_summary"]),
                json.dumps(sim["simulated_payload"]),
                json.dumps(sim["uncertainty"]),
                sim["limitations"],
                now,
            ),
        )
        return {"id": sid, "observation_id": body.observation_id, "scenario_name": body.scenario_name, **sim, "created_at": now}


@router.get("/temporal")
def get_temporal_observatory(observation_id: str | None = None) -> dict[str, Any]:
    conn = get_connection()
    try:
        return analyze_temporal_landscape(conn, observation_id=observation_id)
    finally:
        conn.close()


@router.get("/constellations")
def get_constellations() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        return list_constellations(conn)
    finally:
        conn.close()


@router.post("/constellations/auto")
def auto_cluster_constellations(investigation_id: str | None = None) -> list[dict[str, Any]]:
    with db_transaction() as conn:
        return generate_candidate_constellations(conn, investigation_id=investigation_id)


@router.post("/constellations")
def create_manual_constellation(body: ConstellationCreateRequest) -> dict[str, Any]:
    cid = f"const_{uuid.uuid4().hex[:10]}"
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO constellations (id, investigation_id, title, grouping_mode, explanation, metrics_json, created_at, updated_at)
               VALUES (?, ?, ?, 'manual', ?, '{}', ?, ?)""",
            (cid, body.investigation_id, body.title, body.explanation, now, now),
        )
        for m in body.members:
            conn.execute(
                """INSERT OR IGNORE INTO constellation_members (id, constellation_id, member_type, member_id, role_note, added_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (f"cm_{uuid.uuid4().hex[:10]}", cid, m.get("member_type", "observation"), m["member_id"], m.get("role_note", ""), now),
            )
        from app.engines.constellations_engine import get_constellation
        return get_constellation(conn, cid)


@router.get("/missions")
def list_missions() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM research_missions ORDER BY created_at DESC").fetchall()
        return [{**dict(r), "supporting_evidence": json.loads(r["supporting_evidence_json"] or "{}")} for r in rows]
    finally:
        conn.close()


@router.post("/missions/generate")
def generate_missions(investigation_id: str | None = None) -> list[dict[str, Any]]:
    with db_transaction() as conn:
        return generate_research_missions(conn, investigation_id=investigation_id)


@router.patch("/missions/{mission_id}")
def act_on_mission(mission_id: str, body: MissionActionRequest) -> dict[str, Any]:
    now = _now()
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM research_missions WHERE id = ?", (mission_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Mission not found")
        conn.execute(
            "UPDATE research_missions SET status = ?, updated_at = ? WHERE id = ?",
            (body.status, now, mission_id),
        )
        updated = conn.execute("SELECT * FROM research_missions WHERE id = ?", (mission_id,)).fetchone()
        return {**dict(updated), "supporting_evidence": json.loads(updated["supporting_evidence_json"] or "{}")}


@router.post("/qa/run")
def run_qa(seed: int = 42) -> dict[str, Any]:
    return run_scientific_qa_benchmark(seed=seed)


def _execute_async_scan_job(job_id: str, investigation_id: str | None) -> None:
    with db_transaction() as conn:
        row = conn.execute("SELECT cancel_requested FROM async_jobs WHERE id = ?", (job_id,)).fetchone()
        if row and row["cancel_requested"]:
            conn.execute("UPDATE async_jobs SET status = 'cancelled', updated_at = ? WHERE id = ?", (_now(), job_id))
            return
        conn.execute("UPDATE async_jobs SET progress_pct = 35.0, updated_at = ? WHERE id = ?", (_now(), job_id))
        cands = scan_candidate_patterns(conn, investigation_id=investigation_id)
        row2 = conn.execute("SELECT cancel_requested FROM async_jobs WHERE id = ?", (job_id,)).fetchone()
        if row2 and row2["cancel_requested"]:
            conn.execute("UPDATE async_jobs SET status = 'cancelled', updated_at = ? WHERE id = ?", (_now(), job_id))
            return
        conn.execute(
            "UPDATE async_jobs SET status = 'completed', progress_pct = 100.0, result_json = ?, updated_at = ? WHERE id = ?",
            (json.dumps({"candidate_count": len(cands)}), _now(), job_id),
        )


@router.get("/jobs")
def list_jobs() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM async_jobs ORDER BY created_at DESC LIMIT 15").fetchall()
        return [{**dict(r), "result": json.loads(r["result_json"] or "{}")} for r in rows]
    finally:
        conn.close()


@router.post("/jobs/scan-async")
def start_async_scan(background_tasks: BackgroundTasks, investigation_id: str | None = None) -> dict[str, Any]:
    job_id = f"job_{uuid.uuid4().hex[:10]}"
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO async_jobs (id, job_type, status, progress_pct, cancel_requested, result_json, error_message, created_at, updated_at)
               VALUES (?, 'candidate_pattern_scan', 'running', 5.0, 0, '{}', '', ?, ?)""",
            (job_id, now, now),
        )
    background_tasks.add_task(_execute_async_scan_job, job_id, investigation_id)
    return {"id": job_id, "status": "running", "progress_pct": 5.0}


@router.post("/jobs/{job_id}/cancel")
def cancel_job(job_id: str) -> dict[str, Any]:
    now = _now()
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM async_jobs WHERE id = ?", (job_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Job not found")
        conn.execute(
            "UPDATE async_jobs SET cancel_requested = 1, status = CASE WHEN status = 'running' THEN 'cancelled' ELSE status END, updated_at = ? WHERE id = ?",
            (now, job_id),
        )
        updated = conn.execute("SELECT * FROM async_jobs WHERE id = ?", (job_id,)).fetchone()
        return dict(updated)
