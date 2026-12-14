"""Memory Vault search, provenance lineage, and reproducibility replay."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.connection import get_connection
from app.engines.experiments import run_experiment_method

router = APIRouter(prefix="/vault", tags=["vault"])


@router.get("/search")
def search_memory_vault(q: str = "", entity_type: str = "all") -> dict[str, Any]:
    """Search across observations, datasets, transformations, hypotheses, experiments, discoveries, annotations."""
    conn = get_connection()
    pattern = f"%{q.strip()}%"
    try:
        results: dict[str, list[dict[str, Any]]] = {}

        if entity_type in ("all", "observations"):
            rows = conn.execute(
                """SELECT id, title, data_type, epistemic_stage, classification_status, origin_class, source, checksum_sha256, created_at
                   FROM observations
                   WHERE title LIKE ? OR source LIKE ? OR classification_status LIKE ? OR id LIKE ?
                   ORDER BY created_at DESC LIMIT 50""",
                (pattern, pattern, pattern, pattern),
            ).fetchall()
            results["observations"] = [dict(r) for r in rows]

        if entity_type in ("all", "transformations"):
            rows = conn.execute(
                """SELECT id, observation_id, parent_transformation_id, universe_name, operation, seed, lineage_depth, checksum_sha256, created_at
                   FROM transformations
                   WHERE universe_name LIKE ? OR operation LIKE ? OR id LIKE ?
                   ORDER BY created_at DESC LIMIT 50""",
                (pattern, pattern, pattern),
            ).fetchall()
            results["transformations"] = [dict(r) for r in rows]

        if entity_type in ("all", "hypotheses"):
            rows = conn.execute(
                """SELECT id, investigation_id, observation_id, title, statement, status, confidence, competing_group, created_at
                   FROM hypotheses
                   WHERE title LIKE ? OR statement LIKE ? OR status LIKE ?
                   ORDER BY updated_at DESC LIMIT 50""",
                (pattern, pattern, pattern),
            ).fetchall()
            results["hypotheses"] = [dict(r) for r in rows]

        if entity_type in ("all", "experiments"):
            rows = conn.execute(
                """SELECT id, investigation_id, hypothesis_id, observation_id, transformation_id, title, method, status, outcome, seed, metrics_json, created_at
                   FROM experiments
                   WHERE title LIKE ? OR method LIKE ? OR outcome LIKE ? OR notes LIKE ?
                   ORDER BY created_at DESC LIMIT 50""",
                (pattern, pattern, pattern, pattern),
            ).fetchall()
            results["experiments"] = [
                {**dict(r), "metrics": json.loads(r["metrics_json"] or "{}")} for r in rows
            ]

        if entity_type in ("all", "discoveries"):
            rows = conn.execute(
                """SELECT id, investigation_id, observation_id, title, summary, epistemic_stage, verification_status, importance_score, created_at
                   FROM discoveries
                   WHERE title LIKE ? OR summary LIKE ?
                   ORDER BY importance_score DESC LIMIT 50""",
                (pattern, pattern),
            ).fetchall()
            results["discoveries"] = [dict(r) for r in rows]

        if entity_type in ("all", "annotations"):
            rows = conn.execute(
                """SELECT id, target_type, target_id, author, content, epistemic_tag, created_at
                   FROM annotations
                   WHERE content LIKE ? OR epistemic_tag LIKE ?
                   ORDER BY created_at DESC LIMIT 50""",
                (pattern, pattern),
            ).fetchall()
            results["annotations"] = [dict(r) for r in rows]

        if entity_type in ("all", "datasets"):
            rows = conn.execute(
                """SELECT id, name, origin_class, format, license, checksum_sha256, row_count, created_at
                   FROM datasets
                   WHERE name LIKE ? OR description LIKE ? OR license LIKE ?
                   ORDER BY created_at DESC LIMIT 50""",
                (pattern, pattern, pattern),
            ).fetchall()
            results["datasets"] = [dict(r) for r in rows]

        return {"query": q, "results": results}
    finally:
        conn.close()


@router.post("/experiments/{experiment_id}/replay")
def replay_experiment(experiment_id: str) -> dict[str, Any]:
    """Re-run a historical experiment deterministically and verify metric equivalence."""
    conn = get_connection()
    try:
        exp = conn.execute("SELECT * FROM experiments WHERE id = ?", (experiment_id,)).fetchone()
        if not exp:
            raise HTTPException(status_code=404, detail="Experiment not found")
        obs = conn.execute("SELECT * FROM observations WHERE id = ?", (exp["observation_id"],)).fetchone()
        if not obs:
            raise HTTPException(status_code=404, detail="Source observation missing")
        payload = json.loads(obs["raw_payload_json"])
        if exp["transformation_id"]:
            tx = conn.execute(
                "SELECT * FROM transformations WHERE id = ?", (exp["transformation_id"],)
            ).fetchone()
            if tx:
                payload = json.loads(tx["output_payload_json"])

        replayed = run_experiment_method(
            method=exp["method"],
            payload=payload,
            data_type=obs["data_type"],
            parameters=json.loads(exp["parameters_json"] or "{}"),
            seed=int(exp["seed"] or 42),
        )
        original_metrics = json.loads(exp["metrics_json"] or "{}")
        exact_match = replayed["metrics"] == original_metrics and replayed["outcome"] == exp["outcome"]
        return {
            "experiment_id": experiment_id,
            "exact_reproduction": exact_match,
            "original_outcome": exp["outcome"],
            "replayed_outcome": replayed["outcome"],
            "original_metrics": original_metrics,
            "replayed_metrics": replayed["metrics"],
        }
    finally:
        conn.close()
