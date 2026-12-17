"""Discovery Genome: complete computational genealogy & reproduction instructions."""

from __future__ import annotations

import json
import sqlite3
from typing import Any


def build_discovery_genome(conn: sqlite3.Connection, discovery_id: str) -> dict[str, Any]:
    """Assemble the complete navigable genealogy for a discovery."""
    disc = conn.execute("SELECT * FROM discoveries WHERE id = ?", (discovery_id,)).fetchone()
    if not disc:
        raise ValueError(f"Discovery not found: {discovery_id}")

    inv_id = disc["investigation_id"]
    obs_id = disc["observation_id"]
    exp_id = disc["experiment_id"]

    observations = []
    if obs_id:
        observations = [
            dict(r) for r in conn.execute("SELECT * FROM observations WHERE id = ?", (obs_id,)).fetchall()
        ]
    elif inv_id:
        observations = [
            dict(r)
            for r in conn.execute("SELECT * FROM observations WHERE investigation_id = ?", (inv_id,)).fetchall()
        ]

    obs_ids = [o["id"] for o in observations]
    datasets = []
    for o in observations:
        if o.get("dataset_id"):
            ds = conn.execute("SELECT * FROM datasets WHERE id = ?", (o["dataset_id"],)).fetchone()
            if ds:
                datasets.append(dict(ds))

    representations = (
        [
            dict(r)
            for r in conn.execute(
                f"SELECT id, observation_id, rep_type, label, summary_json, created_at FROM representations WHERE observation_id IN ({','.join('?' * len(obs_ids))})",
                obs_ids,
            ).fetchall()
        ]
        if obs_ids
        else []
    )

    transformations = (
        [
            dict(r)
            for r in conn.execute(
                f"SELECT id, observation_id, parent_transformation_id, universe_name, operation, params_json, seed, lineage_depth, output_summary_json, checksum_sha256, created_at FROM transformations WHERE observation_id IN ({','.join('?' * len(obs_ids))}) ORDER BY lineage_depth ASC",
                obs_ids,
            ).fetchall()
        ]
        if obs_ids
        else []
    )

    experiments = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM experiments WHERE investigation_id = ? OR id = ? ORDER BY created_at ASC",
            (inv_id, exp_id),
        ).fetchall()
    ]
    hypotheses = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM hypotheses WHERE investigation_id = ? ORDER BY created_at ASC",
            (inv_id,),
        ).fetchall()
    ]
    branches = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM discovery_branches WHERE investigation_id = ? ORDER BY created_at ASC",
            (inv_id,),
        ).fetchall()
    ]
    sibling_discoveries = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM discoveries WHERE investigation_id = ? ORDER BY created_at ASC",
            (inv_id,),
        ).fetchall()
    ]

    failed_experiments = [e for e in experiments if e["outcome"] in ("failed", "refuted", "error")]

    # Build navigable genealogy graph (nodes + edges)
    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    for o in observations:
        nodes.append({"id": o["id"], "kind": "observation", "label": o["title"], "stage": o["epistemic_stage"]})
    for t in transformations:
        nodes.append({"id": t["id"], "kind": "transformation", "label": f"{t['universe_name']} ({t['operation']})", "stage": "mathematical_representation"})
        edges.append({"source": t["parent_transformation_id"] or t["observation_id"], "target": t["id"], "relation": t["operation"]})
    for h in hypotheses:
        nodes.append({"id": h["id"], "kind": "hypothesis", "label": h["title"], "stage": h["status"]})
        if h.get("observation_id"):
            edges.append({"source": h["observation_id"], "target": h["id"], "relation": "motivates_hypothesis"})
    for e in experiments:
        nodes.append({"id": e["id"], "kind": "experiment", "label": f"{e['title']} [{e['outcome']}]", "stage": e["outcome"]})
        src = e.get("hypothesis_id") or e.get("transformation_id") or e.get("observation_id")
        if src:
            edges.append({"source": src, "target": e["id"], "relation": e["method"]})
    for sd in sibling_discoveries:
        nodes.append({"id": sd["id"], "kind": "discovery", "label": sd["title"], "stage": sd["verification_status"]})
        src = sd.get("experiment_id") or sd.get("observation_id")
        if src:
            edges.append({"source": src, "target": sd["id"], "relation": "yields_discovery"})
    for br in branches:
        nodes.append({"id": br["id"], "kind": "branch", "label": br["name"], "stage": br["status"]})
        if br.get("discovery_id"):
            edges.append({"source": br["discovery_id"], "target": br["id"], "relation": "branches_to"})

    reproduction_instructions = {
        "discovery_id": discovery_id,
        "observation_ids": obs_ids,
        "replay_experiment_ids": [e["id"] for e in experiments if e.get("seed") is not None],
        "api_replay_endpoint": f"/api/v1/vault/experiments/{exp_id}/replay" if exp_id else None,
        "steps": [
            "1. Verify observation SHA-256 checksum via /api/v1/system/integrity.",
            "2. Re-apply listed transformations in lineage_depth order with recorded seeds.",
            "3. Replay each seeded experiment via POST /api/v1/vault/experiments/{id}/replay and verify exact_reproduction=true.",
        ],
    }

    return {
        "discovery": {**dict(disc), "tags": json.loads(disc["tags_json"] or "[]")},
        "provenance": {
            "datasets": [{"id": d["id"], "name": d["name"], "origin_class": d["origin_class"], "license": d["license"], "checksum": d["checksum_sha256"]} for d in datasets],
            "observations": [{"id": o["id"], "title": o["title"], "source": o["source"], "checksum": o["checksum_sha256"]} for o in observations],
        },
        "representations": representations,
        "transformations": transformations,
        "hypotheses": hypotheses,
        "experiments": [
            {
                **e,
                "metrics": json.loads(e["metrics_json"] or "{}"),
                "reproducibility": json.loads(e["reproducibility_json"] or "{}"),
            }
            for e in experiments
        ],
        "failed_experiments": [
            {"id": e["id"], "title": e["title"], "outcome": e["outcome"], "notes": e["notes"]}
            for e in failed_experiments
        ],
        "branches": branches,
        "genealogy_graph": {"nodes": nodes, "edges": edges},
        "reproduction_instructions": reproduction_instructions,
    }
