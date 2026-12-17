"""Experiment Chamber, hypotheses, and discoveries endpoints."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.connection import db_transaction, get_connection
from app.engines.experiments import EXPERIMENT_METHODS, run_experiment_trials
from app.schemas import DiscoveryCreate, ExperimentRunRequest, HypothesisCreate

router = APIRouter(tags=["experiments"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@router.get("/hypotheses")
def list_hypotheses(investigation_id: str | None = None) -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        if investigation_id:
            rows = conn.execute(
                "SELECT * FROM hypotheses WHERE investigation_id = ? ORDER BY updated_at DESC",
                (investigation_id,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM hypotheses ORDER BY updated_at DESC").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.post("/hypotheses")
def create_hypothesis(body: HypothesisCreate) -> dict[str, Any]:
    hyp_id = f"hyp_{uuid.uuid4().hex[:10]}"
    now = _now()
    stage = "unresolved_question" if body.status == "unresolved" else "hypothesis"
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO hypotheses
               (id, investigation_id, observation_id, title, statement, epistemic_stage, status,
                confidence, competing_group, rationale, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                hyp_id,
                body.investigation_id,
                body.observation_id,
                body.title,
                body.statement,
                stage,
                body.status,
                body.confidence,
                body.competing_group,
                body.rationale,
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM hypotheses WHERE id = ?", (hyp_id,)).fetchone()
        return dict(row)


@router.get("/experiments/methods")
def list_experiment_methods() -> list[dict[str, Any]]:
    return EXPERIMENT_METHODS


@router.get("/experiments")
def list_experiments(investigation_id: str | None = None, observation_id: str | None = None) -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        query = "SELECT * FROM experiments WHERE 1=1"
        params: list[Any] = []
        if investigation_id:
            query += " AND investigation_id = ?"
            params.append(investigation_id)
        if observation_id:
            query += " AND observation_id = ?"
            params.append(observation_id)
        query += " ORDER BY created_at DESC"
        rows = conn.execute(query, params).fetchall()
        return [
            {
                **dict(r),
                "variables": json.loads(r["variables_json"] or "{}"),
                "parameters": json.loads(r["parameters_json"] or "{}"),
                "metrics": json.loads(r["metrics_json"] or "{}"),
                "comparison": json.loads(r["comparison_json"] or "{}"),
                "reproducibility": json.loads(r["reproducibility_json"] or "{}"),
                "confidence_interval": json.loads(r["confidence_interval_json"] or "{}")
                if "confidence_interval_json" in r.keys()
                else {},
            }
            for r in rows
        ]
    finally:
        conn.close()


@router.post("/experiments/run")
def execute_experiment(body: ExperimentRunRequest) -> dict[str, Any]:
    with db_transaction() as conn:
        obs = conn.execute("SELECT * FROM observations WHERE id = ?", (body.observation_id,)).fetchone()
        if not obs:
            raise HTTPException(status_code=404, detail="Observation not found")

        payload = json.loads(obs["raw_payload_json"])
        if body.transformation_id:
            tx = conn.execute(
                "SELECT * FROM transformations WHERE id = ?", (body.transformation_id,)
            ).fetchone()
            if not tx:
                raise HTTPException(status_code=404, detail="Transformation universe not found")
            payload = json.loads(tx["output_payload_json"])

        comp_payload = None
        if body.compare_transformation_id:
            comp_tx = conn.execute(
                "SELECT * FROM transformations WHERE id = ?", (body.compare_transformation_id,)
            ).fetchone()
            if comp_tx:
                comp_payload = json.loads(comp_tx["output_payload_json"])

        result = run_experiment_trials(
            method=body.method,
            payload=payload,
            data_type=obs["data_type"],
            parameters=body.parameters,
            seed=body.seed,
            n_trials=body.n_trials,
            comparison_payload=comp_payload,
        )

        exp_id = f"exp_{uuid.uuid4().hex[:10]}"
        now = _now()
        conn.execute(
            """INSERT INTO experiments
               (id, investigation_id, hypothesis_id, observation_id, transformation_id, title, method,
                variables_json, parameters_json, seed, status, outcome, metrics_json, comparison_json,
                reproducibility_json, notes, expected_outcome, effect_size, confidence_interval_json, n_trials, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                exp_id,
                body.investigation_id or obs["investigation_id"],
                body.hypothesis_id,
                body.observation_id,
                body.transformation_id,
                body.title,
                body.method,
                json.dumps(body.variables),
                json.dumps(body.parameters),
                body.seed,
                result["status"],
                result["outcome"],
                json.dumps(result["metrics"]),
                json.dumps(result["comparison"]),
                json.dumps(result["reproducibility"]),
                body.notes,
                body.expected_outcome,
                result.get("effect_size"),
                json.dumps(result.get("confidence_interval", {})),
                result.get("n_trials", body.n_trials),
                now,
            ),
        )

        if body.hypothesis_id and result["outcome"] in ("validated", "refuted"):
            new_h_status = "supported" if result["outcome"] == "validated" else "refuted"
            conn.execute(
                "UPDATE hypotheses SET status = ?, updated_at = ? WHERE id = ?",
                (new_h_status, now, body.hypothesis_id),
            )

        row = conn.execute("SELECT * FROM experiments WHERE id = ?", (exp_id,)).fetchone()
        return {
            **dict(row),
            "variables": json.loads(row["variables_json"]),
            "parameters": json.loads(row["parameters_json"]),
            "metrics": json.loads(row["metrics_json"]),
            "comparison": json.loads(row["comparison_json"]),
            "reproducibility": json.loads(row["reproducibility_json"]),
            "confidence_interval": json.loads(row["confidence_interval_json"] or "{}"),
        }


@router.get("/discoveries")
def list_discoveries() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM discoveries ORDER BY importance_score DESC, created_at DESC").fetchall()
        return [{**dict(r), "tags": json.loads(r["tags_json"] or "[]")} for r in rows]
    finally:
        conn.close()


@router.post("/discoveries")
def create_discovery(body: DiscoveryCreate) -> dict[str, Any]:
    disc_id = f"disc_{uuid.uuid4().hex[:10]}"
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO discoveries
               (id, investigation_id, experiment_id, observation_id, title, summary, epistemic_stage,
                verification_status, importance_score, tags_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                disc_id,
                body.investigation_id,
                body.experiment_id,
                body.observation_id,
                body.title,
                body.summary,
                body.epistemic_stage,
                body.verification_status,
                body.importance_score,
                json.dumps(body.tags),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM discoveries WHERE id = ?", (disc_id,)).fetchone()
        return {**dict(row), "tags": json.loads(row["tags_json"] or "[]")}
