"""Observations, investigations, collections, annotations, and Discovery Wall feed."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.db.connection import db_transaction, get_connection
from app.engines.ingestion import infer_payload_shape, parse_uploaded_file, sha256_text
from app.schemas import (
    AnnotationCreate,
    CollectionCreateRequest,
    CollectionItemAddRequest,
    InvestigationCreate,
    ObservationCreate,
    ObservationUpdate,
)

router = APIRouter(tags=["observations"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _serialize_obs(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "investigation_id": row["investigation_id"],
        "dataset_id": row["dataset_id"],
        "title": row["title"],
        "data_type": row["data_type"],
        "epistemic_stage": row["epistemic_stage"],
        "classification_status": row["classification_status"],
        "origin_class": row["origin_class"],
        "source": row["source"],
        "observed_at": row["observed_at"],
        "coordinates": json.loads(row["coordinates_json"]) if row["coordinates_json"] else None,
        "units": row["units"],
        "uncertainty": json.loads(row["uncertainty_json"]) if row["uncertainty_json"] else None,
        "raw_payload": json.loads(row["raw_payload_json"]),
        "artifact_path": row["artifact_path"],
        "checksum_sha256": row["checksum_sha256"],
        "metadata": json.loads(row["metadata_json"] or "{}"),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


@router.get("/discovery/overview")
def get_discovery_overview() -> dict[str, Any]:
    """Aggregate Discovery Wall & Observatory command overview."""
    conn = get_connection()
    try:
        investigations = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM investigations ORDER BY is_sample DESC, updated_at DESC"
            ).fetchall()
        ]
        observations = [
            _serialize_obs(r)
            for r in conn.execute("SELECT * FROM observations ORDER BY created_at DESC LIMIT 30").fetchall()
        ]
        discoveries = [
            {**dict(r), "tags": json.loads(r["tags_json"] or "[]")}
            for r in conn.execute("SELECT * FROM discoveries ORDER BY importance_score DESC, created_at DESC").fetchall()
        ]
        hypotheses = [
            dict(r)
            for r in conn.execute("SELECT * FROM hypotheses ORDER BY updated_at DESC").fetchall()
        ]
        experiments = [
            {
                **dict(r),
                "metrics": json.loads(r["metrics_json"] or "{}"),
                "parameters": json.loads(r["parameters_json"] or "{}"),
            }
            for r in conn.execute("SELECT * FROM experiments ORDER BY created_at DESC LIMIT 20").fetchall()
        ]
        collections = []
        for col in conn.execute("SELECT * FROM research_collections ORDER BY created_at DESC").fetchall():
            items = [
                dict(ci)
                for ci in conn.execute(
                    "SELECT * FROM collection_items WHERE collection_id = ?", (col["id"],)
                ).fetchall()
            ]
            collections.append({**dict(col), "items": items})
        world_events = [
            {
                **dict(r),
                "tags": json.loads(r["tags_json"] or "[]"),
                "topics": json.loads(r["topics_json"] or "[]") if "topics_json" in r.keys() else [],
            }
            for r in conn.execute("SELECT * FROM world_events ORDER BY occurred_at DESC LIMIT 24").fetchall()
        ]
        transformations = [
            {
                "id": r["id"],
                "observation_id": r["observation_id"],
                "parent_transformation_id": r["parent_transformation_id"],
                "universe_name": r["universe_name"],
                "operation": r["operation"],
                "lineage_depth": r["lineage_depth"],
                "seed": r["seed"],
                "output_summary": json.loads(r["output_summary_json"] or "{}"),
                "created_at": r["created_at"],
            }
            for r in conn.execute("SELECT * FROM transformations ORDER BY created_at DESC LIMIT 20").fetchall()
        ]
        candidates = [
            {
                **dict(r),
                "source_ids": json.loads(r["source_ids_json"] or "[]"),
                "statistical_evidence": json.loads(r["statistical_evidence_json"] or "{}"),
            }
            for r in conn.execute("SELECT * FROM candidate_patterns ORDER BY created_at DESC LIMIT 12").fetchall()
        ]
        suggestions = [
            {
                **dict(r),
                "supporting_ids": json.loads(r["supporting_ids_json"] or "[]"),
            }
            for r in conn.execute("SELECT * FROM observer_suggestions ORDER BY created_at DESC LIMIT 10").fetchall()
        ]
        relationships = [
            {**dict(r), "evidence": json.loads(r["evidence_json"] or "{}")}
            for r in conn.execute("SELECT * FROM relationships ORDER BY created_at DESC LIMIT 40").fetchall()
        ]
        return {
            "investigations": investigations,
            "observations": observations,
            "discoveries": discoveries,
            "hypotheses": hypotheses,
            "experiments": experiments,
            "collections": collections,
            "world_events": world_events,
            "transformations": transformations,
            "candidates": candidates,
            "suggestions": suggestions,
            "relationships": relationships,
        }
    finally:
        conn.close()


@router.post("/collections")
def create_collection(body: CollectionCreateRequest) -> dict[str, Any]:
    col_id = f"col_{uuid.uuid4().hex[:10]}"
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO research_collections (id, project_id, title, description, color_token, created_at, updated_at)
               VALUES (?, 'proj_null_observatory', ?, ?, ?, ?, ?)""",
            (col_id, body.title.strip(), body.description.strip(), body.color_token, now, now),
        )
        row = conn.execute("SELECT * FROM research_collections WHERE id = ?", (col_id,)).fetchone()
        return {**dict(row), "items": []}


@router.post("/collections/{collection_id}/items")
def add_collection_item(collection_id: str, body: CollectionItemAddRequest) -> dict[str, Any]:
    now = _now()
    with db_transaction() as conn:
        col = conn.execute("SELECT * FROM research_collections WHERE id = ?", (collection_id,)).fetchone()
        if not col:
            raise HTTPException(status_code=404, detail="Collection not found")
        cid = f"ci_{uuid.uuid4().hex[:10]}"
        conn.execute(
            """INSERT OR IGNORE INTO collection_items (id, collection_id, item_type, item_id, added_at)
               VALUES (?, ?, ?, ?, ?)""",
            (cid, collection_id, body.item_type, body.item_id, now),
        )
        items = [
            dict(ci)
            for ci in conn.execute("SELECT * FROM collection_items WHERE collection_id = ?", (collection_id,)).fetchall()
        ]
        return {**dict(col), "items": items}


@router.get("/collections/{collection_id}/export")
def export_collection(collection_id: str) -> dict[str, Any]:
    conn = get_connection()
    try:
        col = conn.execute("SELECT * FROM research_collections WHERE id = ?", (collection_id,)).fetchone()
        if not col:
            raise HTTPException(status_code=404, detail="Collection not found")
        items = [
            dict(ci)
            for ci in conn.execute("SELECT * FROM collection_items WHERE collection_id = ?", (collection_id,)).fetchall()
        ]
        return {
            "format": "project-null-collection-v1",
            "exported_at": _now(),
            "collection": dict(col),
            "items": items,
        }
    finally:
        conn.close()


@router.get("/investigations")
def list_investigations() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM investigations ORDER BY is_sample DESC, updated_at DESC"
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.post("/investigations")
def create_investigation(body: InvestigationCreate) -> dict[str, Any]:
    inv_id = f"inv_{uuid.uuid4().hex[:10]}"
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO investigations
               (id, project_id, title, question, epistemic_stage, status, is_sample, metadata_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'active', 0, '{}', ?, ?)""",
            (inv_id, body.project_id, body.title, body.question, body.epistemic_stage, now, now),
        )
        row = conn.execute("SELECT * FROM investigations WHERE id = ?", (inv_id,)).fetchone()
        return dict(row)


@router.get("/observations")
def list_observations(investigation_id: str | None = None, stage: str | None = None) -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        query = "SELECT * FROM observations WHERE 1=1"
        params: list[Any] = []
        if investigation_id:
            query += " AND investigation_id = ?"
            params.append(investigation_id)
        if stage:
            query += " AND epistemic_stage = ?"
            params.append(stage)
        query += " ORDER BY created_at DESC"
        rows = conn.execute(query, params).fetchall()
        return [_serialize_obs(r) for r in rows]
    finally:
        conn.close()


@router.get("/observations/{observation_id}")
def get_observation(observation_id: str) -> dict[str, Any]:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Observation not found")
        obs = _serialize_obs(row)
        annotations = [
            dict(a)
            for a in conn.execute(
                "SELECT * FROM annotations WHERE target_type = 'observation' AND target_id = ? ORDER BY created_at DESC",
                (observation_id,),
            ).fetchall()
        ]
        obs["annotations"] = annotations
        return obs
    finally:
        conn.close()


@router.post("/observations")
def create_observation(body: ObservationCreate) -> dict[str, Any]:
    obs_id = f"obs_{uuid.uuid4().hex[:10]}"
    now = _now()
    data_type, normalized_payload = infer_payload_shape(body.raw_payload, body.data_type)
    raw_json = json.dumps(normalized_payload)
    digest = sha256_text(raw_json)

    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO observations
               (id, investigation_id, dataset_id, title, data_type, epistemic_stage, classification_status,
                origin_class, source, observed_at, coordinates_json, units, uncertainty_json,
                raw_payload_json, artifact_path, checksum_sha256, metadata_json, created_at, updated_at)
               VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)""",
            (
                obs_id,
                body.investigation_id,
                body.title,
                data_type,
                body.epistemic_stage,
                body.classification_status,
                body.origin_class,
                body.source,
                body.observed_at or now,
                json.dumps(body.coordinates) if body.coordinates else None,
                body.units,
                json.dumps(body.uncertainty) if body.uncertainty else None,
                raw_json,
                digest,
                json.dumps(body.metadata),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM observations WHERE id = ?", (obs_id,)).fetchone()
        return _serialize_obs(row)


@router.post("/observations/upload")
async def upload_observation_file(
    file: UploadFile = File(...),
    title: str = Form(...),
    investigation_id: str | None = Form(None),
    origin_class: str = Form("unknown"),
    units: str | None = Form(None),
    classification_status: str = Form("unclassified"),
) -> dict[str, Any]:
    content = await file.read()
    parsed = parse_uploaded_file(file.filename or "upload.txt", content)
    obs_id = f"obs_{uuid.uuid4().hex[:10]}"
    ds_id = f"ds_{uuid.uuid4().hex[:10]}"
    now = _now()
    raw_json = json.dumps(parsed["payload"])
    raw_digest = sha256_text(raw_json)

    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO datasets
               (id, project_id, external_source_id, name, description, origin_class, format, license,
                provenance_json, artifact_path, checksum_sha256, row_count, column_count, created_at, updated_at)
               VALUES (?, 'proj_null_observatory', NULL, ?, ?, ?, ?, 'user_supplied', ?, ?, ?, ?, ?, ?, ?)""",
            (
                ds_id,
                title,
                f"Uploaded file: {file.filename}",
                origin_class if origin_class in ("real_world", "synthetic", "hybrid", "unknown") else "unknown",
                parsed["format"],
                json.dumps({"original_filename": file.filename}),
                parsed["artifact_path"],
                parsed["checksum_sha256"],
                parsed["row_count"],
                parsed["column_count"],
                now,
                now,
            ),
        )
        conn.execute(
            """INSERT INTO observations
               (id, investigation_id, dataset_id, title, data_type, epistemic_stage, classification_status,
                origin_class, source, observed_at, coordinates_json, units, uncertainty_json,
                raw_payload_json, artifact_path, checksum_sha256, metadata_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'raw_observation', ?, ?, ?, ?, NULL, ?, NULL, ?, ?, ?, ?, ?, ?)""",
            (
                obs_id,
                investigation_id,
                ds_id,
                title,
                parsed["data_type"],
                classification_status,
                origin_class if origin_class in ("real_world", "synthetic", "hybrid", "unknown") else "unknown",
                f"File Upload ({file.filename})",
                now,
                units,
                raw_json,
                parsed["artifact_path"] or None,
                raw_digest,
                json.dumps({"filename": file.filename, "row_count": parsed["row_count"]}),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM observations WHERE id = ?", (obs_id,)).fetchone()
        return _serialize_obs(row)


@router.patch("/observations/{observation_id}")
def update_observation_metadata(observation_id: str, body: ObservationUpdate) -> dict[str, Any]:
    """Update interpretive classification or stage without ever overwriting raw_payload_json."""
    now = _now()
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Observation not found")
        conn.execute(
            """UPDATE observations SET
               title = COALESCE(?, title),
               epistemic_stage = COALESCE(?, epistemic_stage),
               classification_status = COALESCE(?, classification_status),
               units = COALESCE(?, units),
               investigation_id = COALESCE(?, investigation_id),
               updated_at = ?
               WHERE id = ?""",
            (
                body.title,
                body.epistemic_stage,
                body.classification_status,
                body.units,
                body.investigation_id,
                now,
                observation_id,
            ),
        )
        updated = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
        return _serialize_obs(updated)


@router.post("/annotations")
def create_annotation(body: AnnotationCreate) -> dict[str, Any]:
    ann_id = f"ann_{uuid.uuid4().hex[:10]}"
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO annotations (id, target_type, target_id, author, content, epistemic_tag, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (ann_id, body.target_type, body.target_id, body.author, body.content, body.epistemic_tag, now, now),
        )
        row = conn.execute("SELECT * FROM annotations WHERE id = ?", (ann_id,)).fetchone()
        return dict(row)
