"""World Graph entities and scientific/global relationships endpoints."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter

from app.db.connection import db_transaction, get_connection
from app.schemas import RelationshipCreate, WorldEventCreate

router = APIRouter(prefix="/world-graph", tags=["world_graph"])


@router.get("")
def get_world_graph(entity_type: str | None = None) -> dict[str, Any]:
    conn = get_connection()
    try:
        if entity_type and entity_type != "all":
            events = conn.execute(
                "SELECT * FROM world_events WHERE entity_type = ? ORDER BY occurred_at DESC",
                (entity_type,),
            ).fetchall()
        else:
            events = conn.execute("SELECT * FROM world_events ORDER BY occurred_at DESC").fetchall()

        obs_nodes = conn.execute(
            "SELECT id, title, data_type, epistemic_stage, origin_class FROM observations ORDER BY created_at DESC LIMIT 30"
        ).fetchall()
        rels = conn.execute("SELECT * FROM relationships ORDER BY created_at DESC").fetchall()
        return {
            "world_events": [
                {**dict(r), "tags": json.loads(r["tags_json"] or "[]")} for r in events
            ],
            "observations": [dict(r) for r in obs_nodes],
            "relationships": [
                {**dict(r), "evidence": json.loads(r["evidence_json"] or "{}")} for r in rels
            ],
        }
    finally:
        conn.close()


@router.post("/events")
def create_world_event(body: WorldEventCreate) -> dict[str, Any]:
    ev_id = f"we_{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).isoformat()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO world_events
               (id, external_source_id, title, entity_type, domain, summary, occurred_at, country, organization, tags_json, metadata_json, created_at)
               VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)""",
            (
                ev_id,
                body.title,
                body.entity_type,
                body.domain,
                body.summary,
                body.occurred_at or now[:10],
                body.country,
                body.organization,
                json.dumps(body.tags),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM world_events WHERE id = ?", (ev_id,)).fetchone()
        return {**dict(row), "tags": json.loads(row["tags_json"] or "[]")}


@router.post("/relationships")
def create_relationship(body: RelationshipCreate) -> dict[str, Any]:
    rel_id = f"rel_{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).isoformat()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO relationships
               (id, source_type, source_id, target_type, target_id, relation_type, weight, evidence_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, '{}', ?)""",
            (
                rel_id,
                body.source_type,
                body.source_id,
                body.target_type,
                body.target_id,
                body.relation_type,
                body.weight,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM relationships WHERE id = ?", (rel_id,)).fetchone()
        return dict(row)
