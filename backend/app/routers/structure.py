"""Structure Room mathematical inspection endpoints."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.connection import db_transaction, get_connection
from app.engines.math_structure import inspect_observation_structure

router = APIRouter(prefix="/structure", tags=["structure"])


@router.get("/{observation_id}")
def inspect_structure(observation_id: str, save_representation: bool = False) -> dict[str, Any]:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Observation not found")
        payload = json.loads(row["raw_payload_json"])
    finally:
        conn.close()

    try:
        analysis = inspect_observation_structure(row["data_type"], payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if save_representation:
        rep_id = f"rep_{uuid.uuid4().hex[:10]}"
        now = datetime.now(timezone.utc).isoformat()
        with db_transaction() as conn:
            conn.execute(
                """INSERT INTO representations
                   (id, observation_id, rep_type, label, epistemic_stage, summary_json, features_json, artifact_path, parameters_json, created_at)
                   VALUES (?, ?, ?, ?, 'mathematical_representation', ?, ?, NULL, '{}', ?)""",
                (
                    rep_id,
                    observation_id,
                    analysis["representation"],
                    f"{analysis['representation']} inspection",
                    json.dumps(analysis.get("summary", {})),
                    json.dumps({"dominant_frequencies": analysis.get("dominant_frequencies", [])}),
                    now,
                ),
            )
            analysis["saved_representation_id"] = rep_id

    return {
        "observation_id": observation_id,
        "title": row["title"],
        "data_type": row["data_type"],
        "origin_class": row["origin_class"],
        "units": row["units"],
        **analysis,
    }
