"""World Graph Relationship, Global Pattern Monitor, and Explainable Relevance Engines."""

from __future__ import annotations

import json
import re
import sqlite3
import uuid
from collections import Counter
from datetime import datetime, timezone
from typing import Any


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _tokenize(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z]{4,}", (text or "").lower()) if w not in {"that", "this", "with", "from", "have", "into", "using"}}


def infer_world_relationships(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    """Build documented & algorithmically inferred relationships with explicit evidence status."""
    events = conn.execute("SELECT * FROM world_events ORDER BY created_at DESC LIMIT 40").fetchall()
    now = _now()
    created: list[dict[str, Any]] = []

    for i in range(len(events)):
        for j in range(i + 1, len(events)):
            a, b = events[i], events[j]
            topics_a = set(json.loads(a["topics_json"] or "[]"))
            topics_b = set(json.loads(b["topics_json"] or "[]"))
            shared_topics = sorted((topics_a & topics_b) - {"Science", "Research publications"})

            if a["external_source_id"] and a["external_source_id"] == b["external_source_id"]:
                rel_type = "shared_source"
                ev_status = "documented"
                weight = 0.65
                evidence = {"source_id": a["external_source_id"], "evidence_status": ev_status}
            elif a["organization"] and b["organization"] and a["organization"] == b["organization"]:
                rel_type = "shared_entity"
                ev_status = "documented"
                weight = 0.78
                evidence = {"organization": a["organization"], "evidence_status": ev_status}
            elif len(shared_topics) >= 1:
                rel_type = "same_topic"
                ev_status = "algorithmic_inferred"
                weight = min(0.9, 0.45 + 0.15 * len(shared_topics))
                evidence = {"shared_topics": shared_topics, "evidence_status": ev_status}
            else:
                continue

            exists = conn.execute(
                """SELECT id FROM relationships
                   WHERE ((source_id = ? AND target_id = ?) OR (source_id = ? AND target_id = ?))
                     AND relation_type = ?""",
                (a["id"], b["id"], b["id"], a["id"], rel_type),
            ).fetchone()
            if exists:
                continue

            rid = f"rel_{uuid.uuid4().hex[:10]}"
            conn.execute(
                """INSERT INTO relationships
                   (id, source_type, source_id, target_type, target_id, relation_type, weight, evidence_json, created_at)
                   VALUES (?, 'world_event', ?, 'world_event', ?, ?, ?, ?, ?)""",
                (rid, a["id"], b["id"], rel_type, round(weight, 4), json.dumps(evidence), now),
            )
            created.append({"id": rid, "source_id": a["id"], "target_id": b["id"], "relation_type": rel_type, "evidence": evidence})

    return created


def detect_global_patterns(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    """Analyze World Graph events while controlling for source coverage & duplicate artifacts."""
    events = conn.execute("SELECT * FROM world_events ORDER BY retrieval_time DESC, created_at DESC LIMIT 80").fetchall()
    if len(events) < 2:
        return []

    topic_counts: Counter[str] = Counter()
    topic_events: dict[str, list[str]] = {}
    topic_sources: dict[str, set[str]] = {}
    for ev in events:
        topics = json.loads(ev["topics_json"] or "[]")
        src_id = ev["external_source_id"] or "manual_seed"
        for t in topics:
            if t in ("Science", "Research publications"):
                continue
            topic_counts[t] += 1
            topic_events.setdefault(t, []).append(ev["id"])
            topic_sources.setdefault(t, set()).add(src_id)

    now = _now()
    patterns: list[dict[str, Any]] = []
    for topic, count in topic_counts.most_common(5):
        if count < 2:
            continue
        sources = sorted(topic_sources[topic])
        title = f"Topic Concentration: {topic} ({count} indexed items)"
        existing = conn.execute("SELECT id FROM global_pattern_candidates WHERE title = ?", (title,)).fetchone()
        if existing:
            continue

        pid = f"gpat_{uuid.uuid4().hex[:10]}"
        alt_explanations = [
            f"Source coverage bias: {len(sources)} source(s) ({', '.join(sources)}) contributed these entries; an increase may reflect connector query scope rather than a real-world surge.",
            "Duplicate or overlapping preprints/publications across bibliographic indexes.",
        ]
        conn.execute(
            """INSERT INTO global_pattern_candidates
               (id, pattern_type, title, description, supporting_event_ids_json, sources_json, time_period,
                sample_size, method, uncertainty_json, alternative_explanations_json, validation_status, created_at)
               VALUES (?, 'emerging_topic_cluster', ?, ?, ?, ?, 'current_local_index', ?, 'cross_source_topic_frequency', ?, ?, 'candidate', ?)""",
            (
                pid,
                title,
                f"Detected {count} world events tagged '{topic}' across {len(sources)} distinct source(s).",
                json.dumps(topic_events[topic][:12]),
                json.dumps(sources),
                count,
                json.dumps({"distinct_sources": len(sources), "caveat": "Not a causal signal."}),
                json.dumps(alt_explanations),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM global_pattern_candidates WHERE id = ?", (pid,)).fetchone()
        patterns.append(_serialize_gpat(row))

    if not patterns:
        rows = conn.execute("SELECT * FROM global_pattern_candidates ORDER BY created_at DESC LIMIT 10").fetchall()
        return [_serialize_gpat(r) for r in rows]
    return patterns


def _serialize_gpat(row: Any) -> dict[str, Any]:
    return {
        **dict(row),
        "supporting_event_ids": json.loads(row["supporting_event_ids_json"] or "[]"),
        "sources": json.loads(row["sources_json"] or "[]"),
        "uncertainty": json.loads(row["uncertainty_json"] or "{}"),
        "alternative_explanations": json.loads(row["alternative_explanations_json"] or "[]"),
    }


def compute_explainable_relevance(
    conn: sqlite3.Connection,
    investigation_id: str | None = None,
) -> list[dict[str, Any]]:
    """Compute transparent, factorized relevance scores linking World Graph items to active NULL investigation."""
    pref_row = conn.execute("SELECT * FROM relevance_preferences WHERE id = 'relpref_primary'").fetchone()
    pref_topics = set(json.loads(pref_row["topics_json"] or "[]")) if pref_row else set()
    pref_entities = {e.lower() for e in json.loads(pref_row["entities_json"] or "[]")} if pref_row else set()
    pref_sources = set(json.loads(pref_row["preferred_sources_json"] or "[]")) if pref_row else set()
    weights = json.loads(pref_row["weights_json"] or "{}") if pref_row else {
        "topic": 0.35, "entity": 0.2, "investigation": 0.25, "recency": 0.1, "source_quality": 0.1
    }

    target_inv_id = investigation_id or (pref_row["active_investigation_id"] if pref_row else None)
    inv_row = conn.execute("SELECT * FROM investigations WHERE id = ?", (target_inv_id,)).fetchone() if target_inv_id else None
    inv_tokens = _tokenize(f"{inv_row['title']} {inv_row['question']}") if inv_row else set()
    if target_inv_id:
        for o in conn.execute("SELECT title, classification_status FROM observations WHERE investigation_id = ?", (target_inv_id,)).fetchall():
            inv_tokens |= _tokenize(f"{o['title']} {o['classification_status']}")

    events = conn.execute("SELECT * FROM world_events ORDER BY created_at DESC LIMIT 40").fetchall()
    now = _now()
    scored_links: list[dict[str, Any]] = []

    for ev in events:
        ev_topics = set(json.loads(ev["topics_json"] or "[]"))
        ev_tokens = _tokenize(f"{ev['title']} {ev['summary']} {ev['domain']}")
        ev_org = (ev["organization"] or "").lower()

        topic_overlap = sorted(ev_topics & pref_topics)
        topic_score = min(1.0, len(topic_overlap) / max(len(pref_topics), 1) * 2.0) if pref_topics else 0.3

        entity_match = ev_org in pref_entities or any(pe in (ev["summary"] or "").lower() for pe in pref_entities)
        entity_score = 1.0 if entity_match else 0.0

        token_overlap = sorted(ev_tokens & inv_tokens)
        inv_score = min(1.0, len(token_overlap) / 3.0) if inv_tokens else 0.2

        # Recency score: 1.0 for 2024+, 0.4 for historical landmarks
        year_match = re.search(r"(19|20)\d{2}", str(ev["occurred_at"] or ""))
        yr = int(year_match.group(0)) if year_match else 2020
        recency_score = 1.0 if yr >= 2024 else (0.7 if yr >= 2015 else 0.45)

        qual_score = float(ev["quality_score"] or 0.7)
        if ev["external_source_id"] in pref_sources:
            qual_score = min(1.0, qual_score + 0.08)

        total = (
            weights.get("topic", 0.35) * topic_score
            + weights.get("entity", 0.2) * entity_score
            + weights.get("investigation", 0.25) * inv_score
            + weights.get("recency", 0.1) * recency_score
            + weights.get("source_quality", 0.1) * qual_score
        )
        total = round(min(1.0, max(0.0, total)), 4)

        explanation = {
            "weights": weights,
            "factors": {
                "topic_similarity": {"score": round(topic_score, 3), "matched_topics": topic_overlap},
                "entity_match": {"score": round(entity_score, 3), "organization": ev["organization"]},
                "investigation_similarity": {"score": round(inv_score, 3), "matched_terms": token_overlap[:6]},
                "recency": {"score": recency_score, "year": yr},
                "source_quality": {"score": round(qual_score, 3), "source_kind": ev["source_kind"]},
            },
            "reason": (
                f"Matched topics [{', '.join(topic_overlap) or 'none'}], "
                f"investigation keywords [{', '.join(token_overlap[:4]) or 'none'}], "
                f"source quality {qual_score:.2f}."
            ),
        }

        existing = conn.execute(
            "SELECT id, user_decision FROM relevance_links WHERE world_event_id = ? AND investigation_id IS ?",
            (ev["id"], target_inv_id),
        ).fetchone()
        if existing:
            link_id = existing["id"]
            decision = existing["user_decision"]
            conn.execute(
                "UPDATE relevance_links SET score = ?, explanation_json = ?, updated_at = ? WHERE id = ?",
                (total, json.dumps(explanation), now, link_id),
            )
        else:
            link_id = f"relv_{uuid.uuid4().hex[:10]}"
            decision = "pending"
            conn.execute(
                """INSERT INTO relevance_links
                   (id, world_event_id, investigation_id, score, explanation_json, user_decision, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)""",
                (link_id, ev["id"], target_inv_id, total, json.dumps(explanation), now, now),
            )

        scored_links.append({
            "id": link_id,
            "world_event_id": ev["id"],
            "title": ev["title"],
            "source_url": ev["source_url"],
            "source_kind": ev["source_kind"],
            "occurred_at": ev["occurred_at"],
            "investigation_id": target_inv_id,
            "score": total,
            "explanation": explanation,
            "user_decision": decision,
        })

    scored_links.sort(key=lambda x: x["score"], reverse=True)
    return scored_links
