"""Tests for Structure Room mathematics and Parallel Universes lineage."""

from __future__ import annotations


def test_structure_room_1d_and_graph(client):
    # Coupled oscillator seeded observation should have low spectral entropy & dominant FFT peak
    res = client.get("/api/v1/structure/obs_oscillator?save_representation=true")
    assert res.status_code == 200
    data = res.json()
    assert data["representation"] == "1d_signal"
    assert data["summary"]["spectral_entropy"] < 0.6
    assert len(data["dominant_frequencies"]) >= 2
    assert "saved_representation_id" in data

    # Scale-free network seeded observation
    gres = client.get("/api/v1/structure/obs_network")
    assert gres.status_code == 200
    gdata = gres.json()
    assert gdata["representation"] == "graph"
    assert gdata["summary"]["node_count"] == 36
    assert gdata["summary"]["connected_components"] == 1


def test_parallel_universes_branching_and_lineage(client):
    # Branch 1: normalize oscillator
    u1 = client.post(
        "/api/v1/universes",
        json={
            "observation_id": "obs_oscillator",
            "universe_name": "Z-Normalized Oscillator",
            "operation": "normalize_zscore",
        },
    )
    assert u1.status_code == 200
    tx1 = u1.json()
    assert tx1["lineage_depth"] == 1
    assert abs(tx1["output_summary"]["stats"]["mean"]) < 1e-4

    # Branch 2: child of Branch 1 (permute)
    u2 = client.post(
        "/api/v1/universes",
        json={
            "observation_id": "obs_oscillator",
            "parent_transformation_id": tx1["id"],
            "universe_name": "Permuted Surrogate",
            "operation": "permute",
            "seed": 123,
        },
    )
    assert u2.status_code == 200
    tx2 = u2.json()
    assert tx2["lineage_depth"] == 2
    assert tx2["parent_transformation_id"] == tx1["id"]
    # Permutation destroys temporal order -> permutation entropy increases sharply
    assert tx2["output_summary"]["delta"]["perm_entropy_delta"] > 0.1

    # Graph rewiring
    ug = client.post(
        "/api/v1/universes",
        json={
            "observation_id": "obs_network",
            "universe_name": "Rewired Null Graph",
            "operation": "graph_rewire",
            "seed": 99,
        },
    )
    assert ug.status_code == 200
    assert ug.json()["output_summary"]["stats"]["node_count"] == 36
