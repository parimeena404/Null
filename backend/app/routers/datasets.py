"""Datasets & built-in deterministic synthetic mathematical generators."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.connection import db_transaction, get_connection
from app.engines.ingestion import sha256_text
from app.engines.synthetic_datasets import SYNTHETIC_CATALOG
from app.schemas import SyntheticGenerateRequest

router = APIRouter(prefix="/datasets", tags=["datasets"])


@router.get("")
def list_datasets() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM datasets ORDER BY created_at DESC").fetchall()
        return [{**dict(r), "provenance": json.loads(r["provenance_json"] or "{}")} for r in rows]
    finally:
        conn.close()


@router.get("/synthetic/catalog")
def list_synthetic_generators() -> list[dict[str, str]]:
    return [
        {"id": key, "doc": (fn.__doc__ or "").strip()}
        for key, fn in SYNTHETIC_CATALOG.items()
    ]


@router.post("/synthetic/generate")
def generate_synthetic_observation(body: SyntheticGenerateRequest) -> dict[str, Any]:
    fn = SYNTHETIC_CATALOG.get(body.generator_id)
    if not fn:
        raise HTTPException(status_code=404, detail=f"Unknown generator: {body.generator_id}")

    gen = fn(**body.params)
    now = datetime.now(timezone.utc).isoformat()
    obs_id = f"obs_{uuid.uuid4().hex[:10]}"
    ds_id = f"ds_{uuid.uuid4().hex[:10]}"
    payload_str = json.dumps(gen["payload"])
    digest = sha256_text(payload_str)

    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO datasets
               (id, project_id, external_source_id, name, description, origin_class, format, license,
                provenance_json, artifact_path, checksum_sha256, row_count, column_count, created_at, updated_at)
               VALUES (?, 'proj_null_observatory', NULL, ?, ?, 'synthetic', 'json', 'MIT / Local Generated', ?, '', ?, ?, 1, ?, ?)""",
            (
                ds_id,
                gen["title"],
                f"Synthetic mechanism: {gen['mechanism']}",
                json.dumps({"mechanism": gen["mechanism"], "parameters": gen["parameters"], "seed": gen["seed"]}),
                digest,
                len(gen["payload"].get("values", gen["payload"].get("nodes", gen["payload"].get("matrix", [])))),
                now,
                now,
            ),
        )
        conn.execute(
            """INSERT INTO observations
               (id, investigation_id, dataset_id, title, data_type, epistemic_stage, classification_status,
                origin_class, source, observed_at, coordinates_json, units, uncertainty_json,
                raw_payload_json, artifact_path, checksum_sha256, metadata_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'raw_observation', 'synthetic_benchmark', 'synthetic', ?, ?, NULL, ?, ?, ?, NULL, ?, ?, ?, ?)""",
            (
                obs_id,
                body.investigation_id,
                ds_id,
                gen["title"],
                gen["data_type"],
                f"Synthetic Engine ({gen['mechanism']})",
                now,
                gen["units"],
                json.dumps({"numerical_precision": "float64"}),
                payload_str,
                digest,
                json.dumps({"mechanism": gen["mechanism"], "parameters": gen["parameters"], "seed": gen["seed"]}),
                now,
                now,
            ),
        )
    return {
        "observation_id": obs_id,
        "dataset_id": ds_id,
        "title": gen["title"],
        "data_type": gen["data_type"],
        "origin_class": "synthetic",
        "mechanism": gen["mechanism"],
    }
