"""Knowledge Constellations: automatic mathematical clustering & manual concept grouping."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any

import numpy as np

from app.engines.math_structure import analyze_1d_structure


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def generate_candidate_constellations(conn: sqlite3.Connection, investigation_id: str | None = None) -> list[dict[str, Any]]:
    """Group observations with similar entropy/spectral regimes into candidate constellations (never factual claims)."""
    obs_rows = conn.execute("SELECT * FROM observations ORDER BY created_at DESC LIMIT 25").fetchall()
    analyzed: list[tuple[Any, float, float]] = []
    for r in obs_rows:
        payload = json.loads(r["raw_payload_json"])
        if r["data_type"] in ("sequence", "time_series") or "values" in payload:
            try:
                s = analyze_1d_structure(payload)["summary"]
                analyzed.append((r, float(s["permutation_entropy"]), float(s["spectral_entropy"])))
            except Exception:
                continue

    if len(analyzed) < 2:
        return []

    low_complexity = [a for a in analyzed if a[1] < 0.72]
    high_complexity = [a for a in analyzed if a[1] >= 0.72]
    now = _now()
    created: list[dict[str, Any]] = []

    groups = [
        (
            "Candidate Cluster: Structured / Low-Entropy Regimes",
            low_complexity,
            "Auto-grouped by permutation entropy < 0.72. Indicates ordinal regularity; does NOT imply shared physical mechanism.",
        ),
        (
            "Candidate Cluster: High-Entropy / Irregular Regimes",
            high_complexity,
            "Auto-grouped by permutation entropy >= 0.72. Groups irregular, chaotic, or stochastic signals for comparative testing.",
        ),
    ]

    for title, members, explanation in groups:
        if len(members) < 2:
            continue
        existing = conn.execute("SELECT id FROM constellations WHERE title = ?", (title,)).fetchone()
        cid = existing["id"] if existing else f"const_{uuid.uuid4().hex[:10]}"
        mean_pe = round(float(np.mean([m[1] for m in members])), 4)
        mean_se = round(float(np.mean([m[2] for m in members])), 4)
        if not existing:
            conn.execute(
                """INSERT INTO constellations (id, investigation_id, title, grouping_mode, explanation, metrics_json, created_at, updated_at)
                   VALUES (?, ?, ?, 'auto_candidate', ?, ?, ?, ?)""",
                (cid, investigation_id, title, explanation, json.dumps({"mean_pe": mean_pe, "mean_se": mean_se}), now, now),
            )
            for row, pe, se in members:
                conn.execute(
                    """INSERT OR IGNORE INTO constellation_members (id, constellation_id, member_type, member_id, role_note, added_at)
                       VALUES (?, ?, 'observation', ?, ?, ?)""",
                    (f"cm_{uuid.uuid4().hex[:10]}", cid, row["id"], f"PE={pe:.3f}, SE={se:.3f}", now),
                )
        created.append(get_constellation(conn, cid))
    return created


def get_constellation(conn: sqlite3.Connection, constellation_id: str) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM constellations WHERE id = ?", (constellation_id,)).fetchone()
    members = [
        dict(m)
        for m in conn.execute(
            "SELECT * FROM constellation_members WHERE constellation_id = ? ORDER BY added_at ASC",
            (constellation_id,),
        ).fetchall()
    ]
    return {**dict(row), "metrics": json.loads(row["metrics_json"] or "{}"), "members": members}


def list_constellations(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    rows = conn.execute("SELECT id FROM constellations ORDER BY updated_at DESC").fetchall()
    return [get_constellation(conn, r["id"]) for r in rows]
