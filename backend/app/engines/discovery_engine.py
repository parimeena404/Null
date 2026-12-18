"""Candidate Pattern Detector & Discovery Lifecycle Engine.

Implements statistical scanning with negative controls, Benjamini-Hochberg FDR
multiple-comparison correction, and strict lifecycle gating:
OBSERVED -> CANDIDATE -> INVESTIGATING -> TESTED -> REPLICATED | REJECTED | UNRESOLVED.
"""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any

import numpy as np

from app.engines import _stats as stats
from app.engines.math_structure import analyze_1d_structure, compute_permutation_entropy, extract_1d_series


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _bh_fdr(p_values: list[float]) -> list[float]:
    """Benjamini-Hochberg false discovery rate adjusted q-values."""
    m = len(p_values)
    if m == 0:
        return []
    order = np.argsort(p_values)
    ranked = np.empty(m, dtype=float)
    prev = 1.0
    for idx in range(m - 1, -1, -1):
        orig_i = int(order[idx])
        q = min(prev, p_values[orig_i] * m / (idx + 1))
        ranked[orig_i] = round(float(q), 8)
        prev = q
    return ranked.tolist()


def scan_candidate_patterns(
    conn: sqlite3.Connection,
    investigation_id: str | None = None,
    seed: int = 42,
    max_observations: int = 20,
) -> list[dict[str, Any]]:
    """Bounded, reproducible scan for candidate patterns with negative controls & FDR."""
    query = "SELECT * FROM observations"
    params: list[Any] = []
    if investigation_id:
        query += " WHERE investigation_id = ?"
        params.append(investigation_id)
    query += " ORDER BY created_at DESC LIMIT ?"
    params.append(max_observations)

    rows = conn.execute(query, params).fetchall()
    rng = np.random.default_rng(seed)

    series_items: list[tuple[Any, np.ndarray, dict[str, Any]]] = []
    for r in rows:
        payload = json.loads(r["raw_payload_json"])
        if r["data_type"] in ("sequence", "time_series") or "values" in payload:
            try:
                _, vals = extract_1d_series(payload)
                if len(vals) >= 12:
                    st = analyze_1d_structure(payload)["summary"]
                    series_items.append((r, vals, st))
            except Exception:
                continue

    candidates: list[dict[str, Any]] = []
    now = _now()

    # 1. Single-series deterministic structure vs shuffled negative control
    for row, vals, st in series_items:
        obs_pe = float(st["permutation_entropy"])
        surr_pes = [compute_permutation_entropy(rng.permutation(vals), order=3, delay=1) for _ in range(25)]
        surr_mean = float(np.mean(surr_pes))
        surr_std = float(np.std(surr_pes, ddof=1)) if len(surr_pes) > 1 else 1e-4
        z = (obs_pe - surr_mean) / max(surr_std, 1e-4)
        emp_p = float((np.sum(np.array(surr_pes) <= obs_pe) + 1) / (len(surr_pes) + 1))

        if obs_pe < 0.85 and z < -2.0:
            candidates.append({
                "pattern_type": "ordinal_determinism",
                "title": f"Non-Random Ordinal Structure in '{row['title']}'",
                "description": (
                    f"Permutation entropy ({obs_pe}) sits {abs(z):.2f} SD below shuffled negative controls "
                    f"(control mean={surr_mean:.3f}). Requires replication across subsets or transformations."
                ),
                "source_ids": [row["id"]],
                "p_raw": emp_p,
                "statistical_evidence": {
                    "permutation_entropy": obs_pe,
                    "spectral_entropy": st["spectral_entropy"],
                    "z_score_vs_control": round(z, 4),
                    "empirical_p_raw": round(emp_p, 6),
                },
                "uncertainty": {"control_std": round(surr_std, 6), "n_controls": 25},
                "negative_control": {"method": "seeded_permutation_surrogate", "control_mean_pe": round(surr_mean, 6)},
            })

    # 2. Cross-system pairwise Spearman rank similarities with Benjamini-Hochberg FDR
    pair_candidates: list[dict[str, Any]] = []
    raw_ps: list[float] = []
    for i in range(len(series_items)):
        for j in range(i + 1, len(series_items)):
            r1, v1, s1 = series_items[i]
            r2, v2, s2 = series_items[j]
            m = min(len(v1), len(v2))
            if m < 12:
                continue
            rho, p_val = stats.spearmanr(v1[:m], v2[:m])
            if np.isnan(rho):
                continue
            # Also check entropy regime proximity even if index-unaligned
            pe_gap = abs(float(s1["permutation_entropy"]) - float(s2["permutation_entropy"]))
            if abs(float(rho)) >= 0.30 or pe_gap <= 0.08:
                raw_ps.append(float(p_val))
                pair_candidates.append({
                    "pattern_type": "cross_system_echo" if abs(float(rho)) >= 0.30 else "complexity_regime_proximity",
                    "title": f"Structural Echo: '{r1['title'][:28]}' <-> '{r2['title'][:28]}'",
                    "description": (
                        f"Cross-system comparison across {m} aligned points: Spearman rho={rho:.3f} (p={p_val:.4g}), "
                        f"PE gap={pe_gap:.3f}. Correlation or similar entropy never establishes shared mechanism."
                    ),
                    "source_ids": [r1["id"], r2["id"]],
                    "p_raw": float(p_val),
                    "statistical_evidence": {
                        "spearman_rho": round(float(rho), 6),
                        "p_raw": round(float(p_val), 8),
                        "pe_gap": round(pe_gap, 6),
                        "compared_points": m,
                    },
                    "uncertainty": {"sample_size": m, "caveat": "Cross-domain similarity may be coincidental or scale-induced."},
                    "negative_control": {"method": "benjamini_hochberg_fdr_pending", "pe_gap": round(pe_gap, 6)},
                })

    q_vals = _bh_fdr(raw_ps)
    for idx, pc in enumerate(pair_candidates):
        pc["statistical_evidence"]["fdr_q_value"] = q_vals[idx]
        candidates.append(pc)

    saved: list[dict[str, Any]] = []
    for cand in candidates[:15]:
        cid = f"cand_{uuid.uuid4().hex[:10]}"
        # Avoid duplicating identical title + source_ids
        existing = conn.execute(
            "SELECT * FROM candidate_patterns WHERE title = ? AND source_ids_json = ?",
            (cand["title"], json.dumps(cand["source_ids"])),
        ).fetchone()
        if existing:
            saved.append(_serialize_candidate(existing))
            continue

        conn.execute(
            """INSERT INTO candidate_patterns
               (id, investigation_id, pattern_type, title, description, lifecycle_stage,
                source_ids_json, statistical_evidence_json, uncertainty_json, negative_control_json,
                replication_count, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'CANDIDATE', ?, ?, ?, ?, 0, ?, ?)""",
            (
                cid,
                investigation_id,
                cand["pattern_type"],
                cand["title"],
                cand["description"],
                json.dumps(cand["source_ids"]),
                json.dumps(cand["statistical_evidence"]),
                json.dumps(cand["uncertainty"]),
                json.dumps(cand["negative_control"]),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM candidate_patterns WHERE id = ?", (cid,)).fetchone()
        saved.append(_serialize_candidate(row))

    return saved


def _serialize_candidate(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "investigation_id": row["investigation_id"],
        "pattern_type": row["pattern_type"],
        "title": row["title"],
        "description": row["description"],
        "lifecycle_stage": row["lifecycle_stage"],
        "source_ids": json.loads(row["source_ids_json"] or "[]"),
        "statistical_evidence": json.loads(row["statistical_evidence_json"] or "{}"),
        "uncertainty": json.loads(row["uncertainty_json"] or "{}"),
        "negative_control": json.loads(row["negative_control_json"] or "{}"),
        "replication_count": row["replication_count"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }
