"""Tests for serverless compatibility: pure-NumPy _stats fallbacks, stdlib CSV ingestion, and api/index.py ASGI entrypoint."""

from __future__ import annotations

import importlib
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient


def test_numpy_stats_fallback_matches_scipy(monkeypatch):
    import app.engines._stats as st

    rng = np.random.default_rng(77)
    x = np.linspace(0.0, 10.0, 40)
    y = 2.5 * x + rng.normal(0.0, 0.8, size=40)
    z = rng.normal(0.0, 1.0, size=40)

    # SciPy baseline
    assert st.HAS_SCIPY is True
    sci_lin = st.linregress(x, y)
    sci_pear = st.pearsonr(x, y)
    sci_spear = st.spearmanr(x, y)
    sci_ken = st.kendalltau(x, y)
    sci_ks = st.ks_2samp(y, z)
    sci_wass = st.wasserstein_distance(y, z)
    sci_js = st.jensenshannon_distance(np.abs(y) + 1.0, np.abs(z) + 1.0)
    sci_skew = st.skew(y)
    sci_kurt = st.kurtosis(y)

    # Force pure-NumPy fallback mode
    monkeypatch.setattr(st, "HAS_SCIPY", False)

    fb_lin = st.linregress(x, y)
    fb_pear = st.pearsonr(x, y)
    fb_spear = st.spearmanr(x, y)
    fb_ken = st.kendalltau(x, y)
    fb_ks = st.ks_2samp(y, z)
    fb_wass = st.wasserstein_distance(y, z)
    fb_js = st.jensenshannon_distance(np.abs(y) + 1.0, np.abs(z) + 1.0)
    fb_skew = st.skew(y)
    fb_kurt = st.kurtosis(y)

    assert abs(fb_lin[0] - sci_lin[0]) < 1e-9
    assert abs(fb_lin[2] - sci_lin[2]) < 1e-9
    assert abs(fb_lin[3] - sci_lin[3]) < 1e-4
    assert abs(fb_pear[0] - sci_pear[0]) < 1e-9
    assert abs(fb_spear[0] - sci_spear[0]) < 1e-9
    assert abs(fb_ken[0] - sci_ken[0]) < 1e-6
    assert abs(fb_ks[0] - sci_ks[0]) < 1e-9
    assert abs(fb_wass - sci_wass) < 1e-9
    assert abs(fb_js - sci_js) < 1e-6
    assert abs(fb_skew - sci_skew) < 1e-9
    assert abs(fb_kurt - sci_kurt) < 1e-9


def test_stdlib_csv_parser_and_vercel_entrypoint(tmp_path: Path, monkeypatch):
    import app.engines.ingestion as ing

    # Test pure-Python CSV parser fallback when pandas is unavailable
    monkeypatch.setattr(ing, "pd", None)
    csv_bytes = b"t,signal\n0.0,1.2\n0.1,2.4\n0.2,3.1\n0.3,4.0\n"
    parsed = ing.parse_uploaded_file("sample.csv", csv_bytes)
    assert parsed["data_type"] == "time_series"
    assert parsed["row_count"] == 4
    assert parsed["payload"]["values"] == [1.2, 2.4, 3.1, 4.0]

    # Test Vercel entrypoint module with ephemeral /tmp-like DB path and no lifespan invocation
    v_data = tmp_path / "vercel_tmp"
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("NULL_DATA_DIR", str(v_data))
    monkeypatch.setenv("NULL_DB_PATH", str(v_data / "null.db"))

    import app.config as cfg
    import app.db.connection as conn_mod
    import app.db.migrate as mig_mod
    import app.db.seed as seed_mod
    import app.main as main_mod

    importlib.reload(cfg)
    importlib.reload(conn_mod)
    importlib.reload(mig_mod)
    importlib.reload(seed_mod)
    importlib.reload(main_mod)

    import sys
    root_dir = str(Path(__file__).resolve().parents[2])
    if root_dir not in sys.path:
        sys.path.insert(0, root_dir)
    import api.index as vercel_entry
    importlib.reload(vercel_entry)

    # Call TestClient WITHOUT context manager so lifespan is intentionally skipped (simulating Vercel ASGI)
    tc = TestClient(vercel_entry.app)
    res = tc.get("/api/v1/system/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert res.json()["counts"]["observations"] >= 7

    ov = tc.get("/api/v1/discovery/overview")
    assert ov.status_code == 200
    assert len(ov.json()["observations"]) >= 7
