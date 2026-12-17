"""Universal Observation Converter, Metadata-Hidden Views, and 12-Stage Pipeline Inspector."""

from __future__ import annotations

import hashlib
import json
import sqlite3
from typing import Any

import numpy as np

from app.engines.math_structure import (
    analyze_graph_structure,
    extract_1d_series,
    inspect_observation_structure,
)


def build_representations_bundle(obs: dict[str, Any]) -> dict[str, Any]:
    """Generate Original, Normalized, Alternative Graph/Matrix, and Metadata-Hidden views."""
    payload = obs["raw_payload"]
    data_type = obs["data_type"]
    anon_token = "ANON-" + hashlib.sha256(obs["id"].encode("utf-8")).hexdigest()[:8].upper()

    original_summary = inspect_observation_structure(data_type, payload)

    # Normalized representation (where applicable)
    normalized_view: dict[str, Any] | None = None
    alternative_view: dict[str, Any] | None = None

    if data_type in ("sequence", "time_series") or "values" in payload:
        xs, vals = extract_1d_series(payload)
        std = float(np.std(vals, ddof=1)) if len(vals) > 1 else 1.0
        z_vals = ((vals - np.mean(vals)) / (std if std > 1e-12 else 1.0)).tolist()
        normalized_view = {
            "representation_type": "zscore_normalized_series",
            "values": [round(float(v), 6) for v in z_vals[:300]],
            "mean": 0.0,
            "std": 1.0 if std > 1e-12 else 0.0,
            "note": "Mean-centered, unit-variance representation preserving dimensionless shape.",
        }

        # Alternative representation: Quantile-transition directed-projected graph (4 quartile states)
        n_bins = 4
        edges_idx = np.linspace(float(np.min(vals)), float(np.max(vals)) + 1e-9, n_bins + 1)
        states = np.clip(np.digitize(vals, edges_idx) - 1, 0, n_bins - 1)
        trans_counts: dict[tuple[int, int], int] = {}
        for i in range(len(states) - 1):
            pair = (int(min(states[i], states[i + 1])), int(max(states[i], states[i + 1])))
            trans_counts[pair] = trans_counts.get(pair, 0) + 1
        g_payload = {
            "nodes": [{"id": f"Q{q+1}", "label": f"Quartile {q+1}"} for q in range(n_bins)],
            "edges": [
                {"source": f"Q{u+1}", "target": f"Q{v+1}", "weight": w}
                for (u, v), w in trans_counts.items()
            ],
        }
        alternative_view = {
            "representation_type": "ordinal_quartile_transition_graph",
            "graph": g_payload,
            "analysis": analyze_graph_structure(g_payload),
            "note": "Converts a 1D series into a 4-state quartile transition network without changing original data.",
        }

    elif data_type == "graph" or ("nodes" in payload and "edges" in payload):
        nodes = payload.get("nodes", [])
        edges = payload.get("edges", [])
        deg_map: dict[str, int] = {str(n["id"] if isinstance(n, dict) else n): 0 for n in nodes}
        for e in edges:
            u, v = str(e["source"]), str(e["target"])
            deg_map[u] = deg_map.get(u, 0) + 1
            deg_map[v] = deg_map.get(v, 0) + 1
        deg_seq = sorted(deg_map.values(), reverse=True)
        normalized_view = {
            "representation_type": "normalized_degree_distribution",
            "degrees": deg_seq,
            "max_degree": max(deg_seq) if deg_seq else 0,
            "note": "Degree sequence invariant under node relabeling.",
        }
        alternative_view = {
            "representation_type": "degree_sequence_1d_projection",
            "values": deg_seq,
            "note": "Sorted degree sequence enabling spectral/entropy comparison with 1D sequences.",
        }

    elif data_type == "matrix" or "matrix" in payload:
        mat = np.array(payload["matrix"], dtype=float)
        col_norms = np.linalg.norm(mat, axis=0)
        norm_mat = mat / np.where(col_norms > 1e-12, col_norms, 1.0)
        normalized_view = {
            "representation_type": "column_l2_normalized_matrix",
            "shape": list(mat.shape),
            "preview_rows": [[round(float(v), 5) for v in row] for row in norm_mat[:25]],
        }
        corr = np.corrcoef(mat, rowvar=False) if mat.shape[1] >= 2 else np.array([[1.0]])
        corr = np.nan_to_num(corr, nan=0.0)
        g_edges = []
        for i in range(corr.shape[0]):
            for j in range(i + 1, corr.shape[0]):
                if abs(float(corr[i, j])) >= 0.3:
                    g_edges.append({"source": f"C{i}", "target": f"C{j}", "weight": round(float(abs(corr[i, j])), 4)})
        g_payload = {
            "nodes": [{"id": f"C{i}"} for i in range(corr.shape[0])],
            "edges": g_edges,
        }
        alternative_view = {
            "representation_type": "column_correlation_graph",
            "graph": g_payload,
            "note": "Projects matrix columns into a correlation network (|r| >= 0.30).",
        }

    # Metadata-hidden view (explicitly notes limitations of anonymization)
    hidden_view = {
        "anonymous_id": anon_token,
        "hidden_fields": ["title", "source", "units", "classification_status", "origin_class", "calendar_timestamps"],
        "structural_signature": original_summary.get("summary", {}),
        "anonymization_caveat": (
            "Semantic labels and units are masked for blind structural comparison, but distinct sample lengths, "
            "value ranges, or discretization artifacts can still implicitly leak domain clues."
        ),
    }

    return {
        "observation_id": obs["id"],
        "provenance": {
            "title": obs["title"],
            "source": obs["source"],
            "origin_class": obs["origin_class"],
            "units": obs["units"],
            "checksum_sha256": obs["checksum_sha256"],
        },
        "original": original_summary,
        "normalized": normalized_view,
        "alternative": alternative_view,
        "metadata_hidden": hidden_view,
    }


def inspect_pipeline_stages(conn: sqlite3.Connection, observation_id: str) -> dict[str, Any]:
    """Return all 12 inspectable stages of the Observation-to-Discovery Pipeline for an observation."""
    obs = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
    if not obs:
        raise ValueError("Observation not found")

    reps = conn.execute(
        "SELECT id, rep_type, label, summary_json, created_at FROM representations WHERE observation_id = ? ORDER BY created_at DESC",
        (observation_id,),
    ).fetchall()
    txs = conn.execute(
        "SELECT id, universe_name, operation, seed, lineage_depth, created_at FROM transformations WHERE observation_id = ? ORDER BY created_at DESC",
        (observation_id,),
    ).fetchall()
    comps = conn.execute(
        "SELECT id, method, left_id, right_id, result_json, created_at FROM structural_comparisons WHERE left_id = ? OR right_id = ? ORDER BY created_at DESC",
        (observation_id, observation_id),
    ).fetchall()
    cands = conn.execute(
        "SELECT id, title, lifecycle_stage, pattern_type, created_at FROM candidate_patterns WHERE source_ids_json LIKE ? ORDER BY created_at DESC",
        (f"%{observation_id}%",),
    ).fetchall()
    exps = conn.execute(
        "SELECT id, title, method, outcome, n_trials, seed, created_at FROM experiments WHERE observation_id = ? ORDER BY created_at DESC",
        (observation_id,),
    ).fetchall()
    discs = conn.execute(
        "SELECT id, title, verification_status, epistemic_stage, created_at FROM discoveries WHERE observation_id = ? ORDER BY created_at DESC",
        (observation_id,),
    ).fetchall()

    payload = json.loads(obs["raw_payload_json"])
    try:
        features = inspect_observation_structure(obs["data_type"], payload).get("summary", {})
    except Exception:
        features = {}

    stages = [
        {"stage": 1, "name": "Original Data Ingestion", "status": "complete", "artifact_count": 1, "detail": {"checksum_sha256": obs["checksum_sha256"], "source": obs["source"]}},
        {"stage": 2, "name": "Data Validation", "status": "complete", "artifact_count": 1, "detail": {"data_type": obs["data_type"], "origin_class": obs["origin_class"]}},
        {"stage": 3, "name": "Metadata Separation", "status": "complete", "artifact_count": 1, "detail": {"units": obs["units"], "classification_status": obs["classification_status"]}},
        {"stage": 4, "name": "Anonymous Representation", "status": "complete", "artifact_count": len(reps) + 1, "detail": {"saved_representations": [dict(r) for r in reps]}},
        {"stage": 5, "name": "Feature Extraction", "status": "complete" if features else "pending", "artifact_count": len(features), "detail": features},
        {"stage": 6, "name": "Mathematical Transformation", "status": "complete" if txs else "ready", "artifact_count": len(txs), "detail": [dict(t) for t in txs]},
        {"stage": 7, "name": "Structural Comparison", "status": "complete" if comps else "ready", "artifact_count": len(comps), "detail": [dict(c) for c in comps]},
        {"stage": 8, "name": "Candidate Relationship Detection", "status": "complete" if cands else "ready", "artifact_count": len(cands), "detail": [dict(c) for c in cands]},
        {"stage": 9, "name": "Statistical Validation", "status": "complete" if exps else "ready", "artifact_count": len(exps), "detail": [dict(e) for e in exps]},
        {"stage": 10, "name": "Experiment Generation", "status": "complete" if exps else "ready", "artifact_count": len(exps), "detail": [dict(e) for e in exps]},
        {"stage": 11, "name": "Reproducibility Testing", "status": "complete" if any(e["seed"] is not None for e in exps) else "ready", "artifact_count": sum(1 for e in exps if e["seed"] is not None), "detail": {"seeded_runs": sum(1 for e in exps if e["seed"] is not None)}},
        {"stage": 12, "name": "Discovery Preservation", "status": "complete" if discs else "ready", "artifact_count": len(discs), "detail": [dict(d) for d in discs]},
    ]
    return {"observation_id": observation_id, "title": obs["title"], "stages": stages}
