"""Research Mission Generator: proposes honest, evidence-backed optional next investigations."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def generate_research_missions(conn: sqlite3.Connection, investigation_id: str | None = None) -> list[dict[str, Any]]:
    """Inspect current epistemic gaps and generate optional user-approved research missions."""
    proposals: list[dict[str, Any]] = []

    # 1. Observations without any Parallel Universe transformations
    obs_no_tx = conn.execute(
        """SELECT o.id, o.title, o.data_type FROM observations o
           LEFT JOIN transformations t ON o.id = t.observation_id
           WHERE t.id IS NULL LIMIT 3"""
    ).fetchall()
    for o in obs_no_tx:
        proposals.append({
            "mission_type": "invariant_transformation_probe",
            "title": f"Test Invariance of '{o['title'][:36]}'",
            "why_exists": "Observation has zero Parallel Universe branches; invariance vs sensitivity is untested.",
            "supporting_evidence": {"observation_id": o["id"], "data_type": o["data_type"]},
            "investigation_goal": "Spawn a permutation surrogate or scaling branch and inspect surviving properties in Invariant Explorer.",
            "required_data": f"Existing observation {o['id']}",
            "expected_effort": "low (~2 seconds)",
            "limitations": "Tests only the chosen transformation group; does not identify physical origin.",
        })

    # 2. Candidate patterns still in CANDIDATE stage
    untested_cands = conn.execute(
        "SELECT id, title, pattern_type FROM candidate_patterns WHERE lifecycle_stage = 'CANDIDATE' LIMIT 3"
    ).fetchall()
    for c in untested_cands:
        proposals.append({
            "mission_type": "untested_candidate_verification",
            "title": f"Verify Candidate: {c['title'][:38]}",
            "why_exists": "Candidate pattern was detected statistically but has not yet undergone controlled hypothesis testing.",
            "supporting_evidence": {"candidate_id": c["id"], "pattern_type": c["pattern_type"]},
            "investigation_goal": "Run a multi-trial seeded experiment against a randomized surrogate control and promote or reject.",
            "required_data": "Target observation + 10+ trial seed sweep",
            "expected_effort": "low (~5 seconds)",
            "limitations": "Initial candidate detection uses finite samples and may reflect transient alignment.",
        })

    # 3. Validated discoveries missing independent multi-trial replication
    unreplicated = conn.execute(
        """SELECT d.id, d.title, d.experiment_id FROM discoveries d
           WHERE d.verification_status = 'validated' LIMIT 3"""
    ).fetchall()
    for d in unreplicated:
        proposals.append({
            "mission_type": "independent_replication",
            "title": f"Replicate Finding: {d['title'][:38]}",
            "why_exists": "Validated discoveries require deterministic replay or multi-seed replication before generalization.",
            "supporting_evidence": {"discovery_id": d["id"], "experiment_id": d["experiment_id"]},
            "investigation_goal": "Inspect Discovery Genome and replay seeded experiments or test on an independent benchmark.",
            "required_data": f"Discovery {d['id']} provenance",
            "expected_effort": "low (~3 seconds)",
            "limitations": "Replaying on identical data verifies computational reproducibility, not external validity.",
        })

    # 4. Observations with insufficient evidence (no experiments)
    obs_no_exp = conn.execute(
        """SELECT o.id, o.title FROM observations o
           LEFT JOIN experiments e ON o.id = e.observation_id
           WHERE e.id IS NULL LIMIT 2"""
    ).fetchall()
    for o in obs_no_exp:
        proposals.append({
            "mission_type": "missing_negative_control",
            "title": f"Establish Baseline Control for '{o['title'][:32]}'",
            "why_exists": "No statistical experiments or negative controls have been recorded for this observation yet.",
            "supporting_evidence": {"observation_id": o["id"]},
            "investigation_goal": "Run determinism_surrogate_test or periodicity_fft_test with explicit negative control.",
            "required_data": f"Observation {o['id']}",
            "expected_effort": "low (~3 seconds)",
            "limitations": "Single-method tests evaluate only the specified statistical property.",
        })

    now = _now()
    for p in proposals:
        exists = conn.execute("SELECT id FROM research_missions WHERE title = ?", (p["title"],)).fetchone()
        if exists:
            continue
        mid = f"mis_{uuid.uuid4().hex[:10]}"
        conn.execute(
            """INSERT INTO research_missions
               (id, investigation_id, mission_type, title, why_exists, supporting_evidence_json,
                investigation_goal, required_data, expected_effort, limitations, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'proposed', ?, ?)""",
            (
                mid,
                investigation_id,
                p["mission_type"],
                p["title"],
                p["why_exists"],
                json.dumps(p["supporting_evidence"]),
                p["investigation_goal"],
                p["required_data"],
                p["expected_effort"],
                p["limitations"],
                now,
                now,
            ),
        )

    rows = conn.execute("SELECT * FROM research_missions ORDER BY created_at DESC").fetchall()
    return [
        {**dict(r), "supporting_evidence": json.loads(r["supporting_evidence_json"] or "{}")}
        for r in rows
    ]
