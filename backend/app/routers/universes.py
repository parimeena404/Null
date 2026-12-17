"""Parallel Universes branching transformation endpoints."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.connection import db_transaction, get_connection
from app.engines.ingestion import sha256_text
from app.engines.math_structure import inspect_observation_structure
from app.engines.parallel_universe import AVAILABLE_OPERATIONS, apply_transformation
from app.schemas import TransformationCreate

router = APIRouter(prefix="/universes", tags=["universes"])


def _serialize_tx(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "observation_id": row["observation_id"],
        "parent_transformation_id": row["parent_transformation_id"],
        "universe_name": row["universe_name"],
        "operation": row["operation"],
        "params": json.loads(row["params_json"] or "{}"),
        "seed": row["seed"],
        "lineage_depth": row["lineage_depth"],
        "output_summary": json.loads(row["output_summary_json"] or "{}"),
        "output_payload": json.loads(row["output_payload_json"]) if row["output_payload_json"] else None,
        "software_version": json.loads(row["software_version_json"] or "{}") if "software_version_json" in row.keys() else {},
        "checksum_sha256": row["checksum_sha256"],
        "created_at": row["created_at"],
    }


@router.get("/operations")
def list_operations() -> list[dict[str, Any]]:
    return AVAILABLE_OPERATIONS


@router.get("/observation/{observation_id}")
def get_observation_universes(observation_id: str) -> dict[str, Any]:
    conn = get_connection()
    try:
        obs = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
        if not obs:
            raise HTTPException(status_code=404, detail="Observation not found")
        rows = conn.execute(
            "SELECT * FROM transformations WHERE observation_id = ? ORDER BY lineage_depth ASC, created_at ASC",
            (observation_id,),
        ).fetchall()
        universes = [_serialize_tx(r) for r in rows]
        return {
            "observation": {
                "id": obs["id"],
                "title": obs["title"],
                "data_type": obs["data_type"],
                "raw_payload": json.loads(obs["raw_payload_json"]),
            },
            "universes": universes,
        }
    finally:
        conn.close()


@router.get("/{transformation_id}/inspect")
def inspect_universe(transformation_id: str) -> dict[str, Any]:
    conn = get_connection()
    try:
        tx = conn.execute("SELECT * FROM transformations WHERE id = ?", (transformation_id,)).fetchone()
        if not tx:
            raise HTTPException(status_code=404, detail="Transformation universe not found")
        obs = conn.execute("SELECT * FROM observations WHERE id = ?", (tx["observation_id"],)).fetchone()
        payload = json.loads(tx["output_payload_json"])
        analysis = inspect_observation_structure(obs["data_type"], payload)
        return {
            "transformation": _serialize_tx(tx),
            "analysis": analysis,
        }
    finally:
        conn.close()


@router.post("")
def create_parallel_universe(body: TransformationCreate) -> dict[str, Any]:
    with db_transaction() as conn:
        obs = conn.execute("SELECT * FROM observations WHERE id = ?", (body.observation_id,)).fetchone()
        if not obs:
            raise HTTPException(status_code=404, detail="Parent observation not found")

        depth = 1
        source_payload = json.loads(obs["raw_payload_json"])
        if body.parent_transformation_id:
            parent_tx = conn.execute(
                "SELECT * FROM transformations WHERE id = ? AND observation_id = ?",
                (body.parent_transformation_id, body.observation_id),
            ).fetchone()
            if not parent_tx:
                raise HTTPException(status_code=404, detail="Parent transformation not found for observation")
            source_payload = json.loads(parent_tx["output_payload_json"])
            depth = int(parent_tx["lineage_depth"]) + 1

        try:
            res = apply_transformation(
                source_payload=source_payload,
                data_type=obs["data_type"],
                operation=body.operation,
                params=body.params,
                seed=body.seed,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        tx_id = f"univ_{uuid.uuid4().hex[:10]}"
        now = datetime.now(timezone.utc).isoformat()
        out_json = json.dumps(res["payload"])
        digest = sha256_text(out_json)
        summary_bundle = {"stats": res["summary"], "delta": res["delta"]}

        conn.execute(
            """INSERT INTO transformations
               (id, observation_id, parent_transformation_id, universe_name, operation, params_json,
                seed, lineage_depth, output_summary_json, output_payload_json, artifact_path, checksum_sha256, software_version_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)""",
            (
                tx_id,
                body.observation_id,
                body.parent_transformation_id,
                body.universe_name,
                body.operation,
                json.dumps(body.params),
                body.seed,
                depth,
                json.dumps(summary_bundle),
                out_json,
                digest,
                json.dumps(res.get("software_version", {})),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM transformations WHERE id = ?", (tx_id,)).fetchone()
        return _serialize_tx(row)
