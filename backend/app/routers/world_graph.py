"""World Graph entities, public source monitoring, global patterns, and relevance endpoints."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.connection import db_transaction, get_connection
from app.engines.world_connectors import refresh_external_source
from app.engines.world_intelligence import (
    compute_explainable_relevance,
    detect_global_patterns,
    infer_world_relationships,
)
from app.schemas import (
    RelationshipCreate,
    RelevanceDecisionRequest,
    RelevancePreferencesUpdate,
    SourceRefreshRequest,
    SourceToggleRequest,
    TopicCreateRequest,
    WorldEventCreate,
)

router = APIRouter(prefix="/world-graph", tags=["world_graph"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _serialize_event(r: Any) -> dict[str, Any]:
    return {
        **dict(r),
        "tags": json.loads(r["tags_json"] or "[]"),
        "topics": json.loads(r["topics_json"] or "[]") if "topics_json" in r.keys() else [],
        "metadata": json.loads(r["metadata_json"] or "{}"),
    }


@router.get("")
def get_world_graph(
    entity_type: str | None = None,
    topic: str | None = None,
    q: str | None = None,
    investigation_id: str | None = None,
) -> dict[str, Any]:
    with db_transaction() as conn:
        query = "SELECT * FROM world_events WHERE 1=1"
        params: list[Any] = []
        if entity_type and entity_type != "all":
            query += " AND entity_type = ?"
            params.append(entity_type)
        if q and q.strip():
            like = f"%{q.strip()}%"
            query += " AND (title LIKE ? OR summary LIKE ? OR organization LIKE ?)"
            params.extend([like, like, like])
        query += " ORDER BY occurred_at DESC, created_at DESC"
        events = [_serialize_event(r) for r in conn.execute(query, params).fetchall()]
        if topic and topic != "all":
            events = [e for e in events if topic in e["topics"]]

        obs_nodes = [
            dict(r)
            for r in conn.execute(
                "SELECT id, title, data_type, epistemic_stage, origin_class FROM observations ORDER BY created_at DESC LIMIT 30"
            ).fetchall()
        ]
        rels = [
            {**dict(r), "evidence": json.loads(r["evidence_json"] or "{}")}
            for r in conn.execute("SELECT * FROM relationships ORDER BY created_at DESC").fetchall()
        ]
        topics = [dict(r) for r in conn.execute("SELECT * FROM topics ORDER BY is_custom ASC, name ASC").fetchall()]
        sources = [
            {**dict(r), "enabled": bool(r["enabled"])}
            for r in conn.execute("SELECT * FROM external_sources ORDER BY id ASC").fetchall()
        ]
        history = [
            dict(r)
            for r in conn.execute("SELECT * FROM source_retrieval_history ORDER BY retrieved_at DESC LIMIT 20").fetchall()
        ]
        claims = [
            dict(r)
            for r in conn.execute("SELECT * FROM extracted_claims ORDER BY created_at DESC LIMIT 50").fetchall()
        ]
        entities = [dict(r) for r in conn.execute("SELECT * FROM world_entities ORDER BY name ASC LIMIT 60").fetchall()]
        patterns = [
            {
                **dict(r),
                "supporting_event_ids": json.loads(r["supporting_event_ids_json"] or "[]"),
                "sources": json.loads(r["sources_json"] or "[]"),
                "uncertainty": json.loads(r["uncertainty_json"] or "{}"),
                "alternative_explanations": json.loads(r["alternative_explanations_json"] or "[]"),
            }
            for r in conn.execute("SELECT * FROM global_pattern_candidates ORDER BY created_at DESC LIMIT 15").fetchall()
        ]

        pref_row = conn.execute("SELECT * FROM relevance_preferences WHERE id = 'relpref_primary'").fetchone()
        rel_prefs = (
            {
                "active_investigation_id": pref_row["active_investigation_id"],
                "topics": json.loads(pref_row["topics_json"] or "[]"),
                "entities": json.loads(pref_row["entities_json"] or "[]"),
                "preferred_sources": json.loads(pref_row["preferred_sources_json"] or "[]"),
                "geographic_focus": json.loads(pref_row["geographic_focus_json"] or "[]"),
                "weights": json.loads(pref_row["weights_json"] or "{}"),
            }
            if pref_row
            else {}
        )
        relevance_links = compute_explainable_relevance(conn, investigation_id=investigation_id)

        return {
            "world_events": events,
            "observations": obs_nodes,
            "relationships": rels,
            "topics": topics,
            "sources": sources,
            "retrieval_history": history,
            "claims": claims,
            "entities": entities,
            "global_patterns": patterns,
            "relevance_preferences": rel_prefs,
            "relevance_links": relevance_links,
        }


@router.post("/topics")
def create_topic(body: TopicCreateRequest) -> dict[str, Any]:
    now = _now()
    tid = f"top_custom_{uuid.uuid4().hex[:8]}"
    with db_transaction() as conn:
        existing = conn.execute("SELECT * FROM topics WHERE LOWER(name) = LOWER(?)", (body.name.strip(),)).fetchone()
        if existing:
            return dict(existing)
        conn.execute(
            "INSERT INTO topics (id, name, is_custom, description, created_at) VALUES (?, ?, 1, ?, ?)",
            (tid, body.name.strip(), body.description.strip(), now),
        )
        return dict(conn.execute("SELECT * FROM topics WHERE id = ?", (tid,)).fetchone())


@router.patch("/sources/{source_id}")
def update_source_config(source_id: str, body: SourceToggleRequest) -> dict[str, Any]:
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM external_sources WHERE id = ?", (source_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="External source not found")
        if body.enabled is not None:
            conn.execute("UPDATE external_sources SET enabled = ? WHERE id = ?", (1 if body.enabled else 0, source_id))
        if body.schedule_interval_min is not None:
            conn.execute(
                "UPDATE external_sources SET schedule_interval_min = ? WHERE id = ?",
                (body.schedule_interval_min, source_id),
            )
        updated = conn.execute("SELECT * FROM external_sources WHERE id = ?", (source_id,)).fetchone()
        return {**dict(updated), "enabled": bool(updated["enabled"])}


@router.post("/sources/{source_id}/refresh")
def refresh_single_source(source_id: str, body: SourceRefreshRequest | None = None) -> dict[str, Any]:
    req = body or SourceRefreshRequest()
    with db_transaction() as conn:
        try:
            res = refresh_external_source(conn, source_id, query=req.query, max_items=req.max_items)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        new_rels = infer_world_relationships(conn)
        new_pats = detect_global_patterns(conn)
        return {**res, "relationships_inferred": len(new_rels), "patterns_detected": len(new_pats)}


@router.post("/sources/refresh-all")
def refresh_all_enabled_sources(body: SourceRefreshRequest | None = None) -> dict[str, Any]:
    req = body or SourceRefreshRequest()
    with db_transaction() as conn:
        sources = conn.execute("SELECT id FROM external_sources WHERE enabled = 1 AND connector_type != 'manual'").fetchall()
        results = [refresh_external_source(conn, s["id"], query=req.query, max_items=req.max_items) for s in sources]
        new_rels = infer_world_relationships(conn)
        new_pats = detect_global_patterns(conn)
        return {"sources": results, "relationships_inferred": len(new_rels), "patterns_detected": len(new_pats)}


@router.post("/patterns/analyze")
def analyze_global_patterns_endpoint() -> dict[str, Any]:
    with db_transaction() as conn:
        rels = infer_world_relationships(conn)
        pats = detect_global_patterns(conn)
        return {"relationships_inferred": len(rels), "patterns": pats}


@router.put("/relevance/preferences")
def update_relevance_preferences(body: RelevancePreferencesUpdate) -> dict[str, Any]:
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """UPDATE relevance_preferences
               SET active_investigation_id = ?, topics_json = ?, entities_json = ?, preferred_sources_json = ?,
                   geographic_focus_json = ?, weights_json = COALESCE(NULLIF(?, '{}'), weights_json), updated_at = ?
               WHERE id = 'relpref_primary'""",
            (
                body.active_investigation_id,
                json.dumps(body.topics),
                json.dumps(body.entities),
                json.dumps(body.preferred_sources),
                json.dumps(body.geographic_focus),
                json.dumps(body.weights),
                now,
            ),
        )
        return {"updated_at": now, "links": compute_explainable_relevance(conn, body.active_investigation_id)}


@router.get("/relevance")
def get_relevance_links(investigation_id: str | None = None) -> list[dict[str, Any]]:
    with db_transaction() as conn:
        return compute_explainable_relevance(conn, investigation_id=investigation_id)


@router.post("/relevance/{link_id}/decision")
def decide_relevance_link(link_id: str, body: RelevanceDecisionRequest) -> dict[str, Any]:
    now = _now()
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM relevance_links WHERE id = ?", (link_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Relevance link not found")
        conn.execute(
            "UPDATE relevance_links SET user_decision = ?, updated_at = ? WHERE id = ?",
            (body.decision, now, link_id),
        )
        if body.decision == "accepted":
            inv_id = body.add_to_investigation_id or row["investigation_id"]
            if inv_id:
                conn.execute(
                    """INSERT OR IGNORE INTO relationships
                       (id, source_type, source_id, target_type, target_id, relation_type, weight, evidence_json, created_at)
                       VALUES (?, 'world_event', ?, 'investigation', ?, 'research_relevance', ?, ?, ?)""",
                    (
                        f"rel_{uuid.uuid4().hex[:10]}",
                        row["world_event_id"],
                        inv_id,
                        row["score"],
                        json.dumps({"evidence_status": "user_created", "relevance_link_id": link_id}),
                        now,
                    ),
                )
        updated = conn.execute("SELECT * FROM relevance_links WHERE id = ?", (link_id,)).fetchone()
        return {**dict(updated), "explanation": json.loads(updated["explanation_json"] or "{}")}


@router.post("/events")
def create_world_event(body: WorldEventCreate) -> dict[str, Any]:
    ev_id = f"we_{uuid.uuid4().hex[:10]}"
    now = _now()
    chash = hashlib.sha256(f"{body.title.strip().lower()}|{now}".encode("utf-8")).hexdigest()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO world_events
               (id, external_source_id, title, entity_type, domain, summary, occurred_at, country, organization,
                tags_json, metadata_json, created_at, source_url, source_kind, publication_time, retrieval_time,
                topics_json, content_hash, quality_score)
               VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, '', 'primary_source', ?, ?, ?, ?, 0.8)""",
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
                body.occurred_at or now[:10],
                now,
                json.dumps([body.domain] if body.domain else ["Science"]),
                chash,
            ),
        )
        row = conn.execute("SELECT * FROM world_events WHERE id = ?", (ev_id,)).fetchone()
        return _serialize_event(row)


@router.post("/relationships")
def create_relationship(body: RelationshipCreate) -> dict[str, Any]:
    rel_id = f"rel_{uuid.uuid4().hex[:10]}"
    now = _now()
    with db_transaction() as conn:
        conn.execute(
            """INSERT INTO relationships
               (id, source_type, source_id, target_type, target_id, relation_type, weight, evidence_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                rel_id,
                body.source_type,
                body.source_id,
                body.target_type,
                body.target_id,
                body.relation_type,
                body.weight,
                json.dumps({"evidence_status": "user_created"}),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM relationships WHERE id = ?", (rel_id,)).fetchone()
        return {**dict(row), "evidence": json.loads(row["evidence_json"] or "{}")}
