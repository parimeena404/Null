"""Temporal Observatory engine: separates event_time, publication_time, and retrieval_time."""

from __future__ import annotations

import json
import sqlite3
from typing import Any

import numpy as np

from app.engines.math_structure import extract_1d_series


def analyze_temporal_landscape(conn: sqlite3.Connection, observation_id: str | None = None) -> dict[str, Any]:
    """Build multi-clock timeline (event vs publication vs retrieval) and detect regime shifts."""
    obs_rows = conn.execute(
        "SELECT id, title, origin_class, observed_at, created_at, data_type, raw_payload_json FROM observations ORDER BY observed_at ASC"
    ).fetchall()
    world_rows = conn.execute(
        "SELECT id, title, entity_type, occurred_at, created_at FROM world_events ORDER BY occurred_at ASC"
    ).fetchall()
    exp_rows = conn.execute(
        "SELECT id, title, outcome, created_at FROM experiments ORDER BY created_at ASC"
    ).fetchall()

    timeline = []
    for o in obs_rows:
        timeline.append({
            "id": o["id"],
            "kind": "observation",
            "title": o["title"],
            "event_time": o["observed_at"],
            "publication_time": None,
            "retrieval_time": o["created_at"],
        })
    for w in world_rows:
        timeline.append({
            "id": w["id"],
            "kind": f"world_{w['entity_type']}",
            "title": w["title"],
            "event_time": w["occurred_at"],
            "publication_time": w["occurred_at"],
            "retrieval_time": w["created_at"],
        })
    for e in exp_rows:
        timeline.append({
            "id": e["id"],
            "kind": f"experiment_{e['outcome']}",
            "title": e["title"],
            "event_time": e["created_at"],
            "publication_time": None,
            "retrieval_time": e["created_at"],
        })

    # Period comparison & sliding-window change-point detection for selected observation
    regime_analysis: dict[str, Any] = {}
    if observation_id:
        target = next((o for o in obs_rows if o["id"] == observation_id), None)
        if target:
            payload = json.loads(target["raw_payload_json"])
            if target["data_type"] in ("sequence", "time_series") or "values" in payload:
                try:
                    _, vals = extract_1d_series(payload)
                    if len(vals) >= 12:
                        mid = len(vals) // 2
                        first_half = vals[:mid]
                        second_half = vals[mid:]
                        # Sliding window mean shift score
                        win = max(4, min(16, len(vals) // 6))
                        shifts = []
                        for idx in range(win, len(vals) - win):
                            m1 = float(np.mean(vals[idx - win : idx]))
                            m2 = float(np.mean(vals[idx : idx + win]))
                            pooled = float(np.std(vals[idx - win : idx + win])) + 1e-9
                            shifts.append({"index": idx, "shift_z": round(abs(m2 - m1) / pooled, 4)})
                        top_shifts = sorted(shifts, key=lambda x: x["shift_z"], reverse=True)[:5]
                        regime_analysis = {
                            "observation_id": observation_id,
                            "period_1": {"count": len(first_half), "mean": round(float(np.mean(first_half)), 6), "std": round(float(np.std(first_half)), 6)},
                            "period_2": {"count": len(second_half), "mean": round(float(np.mean(second_half)), 6), "std": round(float(np.std(second_half)), 6)},
                            "top_change_points": top_shifts,
                            "causality_disclaimer": "Temporal ordering and regime shifts describe sequence changes only; they do not establish causality.",
                        }
                except Exception:
                    pass

    return {
        "timeline": timeline,
        "regime_analysis": regime_analysis,
        "clock_note": "Distinguishes event_time (when phenomenon occurred), publication_time, and retrieval_time (local ingestion).",
    }
