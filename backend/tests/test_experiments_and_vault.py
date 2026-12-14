"""Tests for Experiment Chamber, failed-experiment logging, Memory Vault search, and replay."""

from __future__ import annotations


def test_experiments_coexisting_hypotheses_and_replay(client):
    # Create competing hypothesis
    hyp = client.post(
        "/api/v1/hypotheses",
        json={
            "investigation_id": "inv_regime_transition",
            "observation_id": "obs_logistic",
            "title": "Determinism Check on Logistic Orbit",
            "statement": "Logistic map has lower permutation entropy than shuffled surrogates.",
            "status": "testing",
            "competing_group": "chaos_vs_noise",
        },
    )
    assert hyp.status_code == 200
    hyp_id = hyp.json()["id"]

    # Run determinism surrogate experiment -> should validate determinism
    exp = client.post(
        "/api/v1/experiments/run",
        json={
            "observation_id": "obs_logistic",
            "hypothesis_id": hyp_id,
            "title": "Logistic Map Surrogate Permutation Entropy Test",
            "method": "determinism_surrogate_test",
            "parameters": {"n_surrogates": 30, "alpha": 0.05},
            "seed": 42,
        },
    )
    assert exp.status_code == 200
    exp_data = exp.json()
    assert exp_data["outcome"] == "validated"
    assert exp_data["metrics"]["empirical_p_value"] <= 0.05

    # Replay experiment from Memory Vault and verify exact metric reproduction
    replay = client.post(f"/api/v1/vault/experiments/{exp_data['id']}/replay")
    assert replay.status_code == 200
    assert replay.json()["exact_reproduction"] is True

    # Run incompatible method on graph observation to verify failed-experiment preservation
    failed_exp = client.post(
        "/api/v1/experiments/run",
        json={
            "observation_id": "obs_network",
            "title": "Intentional Method Mismatch Check",
            "method": "periodicity_fft_test",
            "seed": 42,
            "notes": "Recording failed method applicability.",
        },
    )
    assert failed_exp.status_code == 200
    assert failed_exp.json()["outcome"] == "failed"

    # Search Memory Vault
    search = client.get("/api/v1/vault/search?q=Logistic")
    assert search.status_code == 200
    res = search.json()["results"]
    assert len(res["observations"]) >= 1
    assert len(res["experiments"]) >= 1
