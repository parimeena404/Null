"""Tests for Master Prompt 02 Scientific Discovery Engine endpoints & methodology guarantees."""

from __future__ import annotations


def test_pipeline_converter_and_anonymous_view(client):
    pipe = client.get("/api/v1/engine/pipeline/obs_oscillator")
    assert pipe.status_code == 200
    stages = pipe.json()["stages"]
    assert len(stages) == 12
    assert stages[0]["name"] == "Original Data Ingestion"
    assert stages[11]["name"] == "Discovery Preservation"

    rep = client.get("/api/v1/engine/representations/obs_oscillator")
    assert rep.status_code == 200
    body = rep.json()
    assert body["normalized"]["representation_type"] == "zscore_normalized_series"
    assert body["alternative"]["representation_type"] == "ordinal_quartile_transition_graph"
    assert body["metadata_hidden"]["anonymous_id"].startswith("ANON-")
    assert "anonymization_caveat" in body["metadata_hidden"]


def test_structural_comparison_and_invariants(client):
    # Compare coupled oscillator against its z-normalized parallel universe
    cmp_res = client.post(
        "/api/v1/engine/compare",
        json={
            "left_type": "observation",
            "left_id": "obs_oscillator",
            "right_type": "transformation",
            "right_id": "univ_osc_zscore",
            "method": "pearson_correlation",
        },
    )
    assert cmp_res.status_code == 200
    cdata = cmp_res.json()
    assert cdata["result"]["pearson_r"] > 0.999
    assert "limitations" in cdata
    assert "never proves shared mechanism" in cdata["interpretation"]

    # Bounded DTW & Spectral JS
    dtw = client.post(
        "/api/v1/engine/compare",
        json={
            "left_type": "observation",
            "left_id": "obs_oscillator",
            "right_type": "observation",
            "right_id": "obs_logistic",
            "method": "dynamic_time_warping",
        },
    )
    assert dtw.status_code == 200
    assert dtw.json()["result"]["normalized_dtw_distance"] > 0

    # Graph comparison rejection on 1D signals
    bad = client.post(
        "/api/v1/engine/compare",
        json={
            "left_type": "observation",
            "left_id": "obs_oscillator",
            "right_type": "observation",
            "right_id": "obs_network",
            "method": "pearson_correlation",
        },
    )
    assert bad.status_code == 422

    # Invariant Explorer: scale group preserves permutation & spectral entropy, permutation destroys them
    inv_scale = client.post(
        "/api/v1/engine/invariants/check",
        json={"observation_id": "obs_oscillator", "transformation_group": "scale_group", "tolerance": 1e-4},
    )
    assert inv_scale.status_code == 200
    survived = {p["property"] for p in inv_scale.json()["survived_properties"]}
    assert "permutation_entropy" in survived
    assert "spectral_entropy" in survived

    inv_perm = client.post(
        "/api/v1/engine/invariants/check",
        json={"observation_id": "obs_oscillator", "transformation_group": "permutation_group", "tolerance": 1e-3},
    )
    assert inv_perm.status_code == 200
    lost = {p["property"] for p in inv_perm.json()["lost_properties"]}
    assert "permutation_entropy" in lost


def test_candidate_scan_genome_whatif_temporal_constellations_missions_qa(client):
    # Candidate scan & lifecycle transition
    scan = client.post("/api/v1/engine/candidates/scan?investigation_id=inv_regime_transition")
    assert scan.status_code == 200
    cands = scan.json()
    assert len(cands) >= 1
    cid = cands[0]["id"]
    upd = client.patch(f"/api/v1/engine/candidates/{cid}", json={"lifecycle_stage": "INVESTIGATING"})
    assert upd.status_code == 200
    assert upd.json()["lifecycle_stage"] == "INVESTIGATING"

    # Discovery Genome
    genome = client.get("/api/v1/engine/genome/disc_spectral_signature")
    assert genome.status_code == 200
    gdata = genome.json()
    assert len(gdata["transformations"]) >= 2
    assert len(gdata["experiments"]) >= 2
    assert len(gdata["failed_experiments"]) >= 1
    assert len(gdata["genealogy_graph"]["nodes"]) >= 4

    # What-If Simulation
    whatif = client.post(
        "/api/v1/engine/whatif",
        json={
            "observation_id": "obs_oscillator",
            "scenario_name": "Double Noise Variance Test",
            "simulation_type": "noise_sweep",
            "parameters": {"noise_std_multiplier": 0.75},
            "seed": 42,
        },
    )
    assert whatif.status_code == 200
    assert whatif.json()["is_simulation"] is True
    assert len(whatif.json()["assumptions"]) >= 1

    # Temporal Observatory
    temp = client.get("/api/v1/engine/temporal?observation_id=obs_oscillator")
    assert temp.status_code == 200
    assert len(temp.json()["timeline"]) >= 5
    assert "period_1" in temp.json()["regime_analysis"]

    # Constellations auto-clustering
    consts = client.post("/api/v1/engine/constellations/auto?investigation_id=inv_regime_transition")
    assert consts.status_code == 200
    assert len(consts.json()) >= 1

    # Missions generation & accept/reject
    missions = client.post("/api/v1/engine/missions/generate?investigation_id=inv_regime_transition")
    assert missions.status_code == 200
    assert len(missions.json()) >= 1
    mid = missions.json()[0]["id"]
    act = client.patch(f"/api/v1/engine/missions/{mid}", json={"status": "accepted"})
    assert act.status_code == 200
    assert act.json()["status"] == "accepted"

    # Multi-trial Experiment with Effect Size & CI
    mt = client.post(
        "/api/v1/experiments/run",
        json={
            "observation_id": "obs_logistic",
            "title": "Multi-trial Determinism Check",
            "method": "determinism_surrogate_test",
            "parameters": {"n_surrogates": 20, "alpha": 0.05},
            "expected_outcome": "validated",
            "n_trials": 3,
            "seed": 42,
        },
    )
    assert mt.status_code == 200
    assert mt.json()["n_trials"] == 3
    assert "ci_95_low" in mt.json()["confidence_interval"]

    # Scientific QA Benchmark
    qa = client.post("/api/v1/engine/qa/run")
    assert qa.status_code == 200
    qadata = qa.json()
    assert qadata["accuracy"] >= 0.85
    assert qadata["false_positives_on_negative_controls"] == 0
