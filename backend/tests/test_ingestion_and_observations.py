"""Tests for universal observation ingestion, raw data immutability, CSV upload, and synthetic data."""

from __future__ import annotations


def test_unclassified_observation_preserves_raw_payload(client):
    payload_vals = [1.2, 3.4, 2.1, 5.8, 4.9, 7.3, 6.2]
    res = client.post(
        "/api/v1/observations",
        json={
            "title": "Unclassified Sensor Anomaly",
            "data_type": "unknown",
            "classification_status": "unclassified",
            "origin_class": "unknown",
            "units": "mV",
            "raw_payload": payload_vals,
        },
    )
    assert res.status_code == 200
    obs = res.json()
    obs_id = obs["id"]
    assert obs["data_type"] == "sequence"
    assert obs["classification_status"] == "unclassified"
    assert obs["raw_payload"]["values"] == [float(v) for v in payload_vals]
    orig_checksum = obs["checksum_sha256"]

    # Update interpretive metadata — raw payload & checksum must remain unchanged
    patch = client.patch(
        f"/api/v1/observations/{obs_id}",
        json={"epistemic_stage": "candidate_pattern", "classification_status": "tentative_oscillation"},
    )
    assert patch.status_code == 200
    updated = patch.json()
    assert updated["checksum_sha256"] == orig_checksum
    assert updated["raw_payload"]["values"] == [float(v) for v in payload_vals]
    assert updated["epistemic_stage"] == "candidate_pattern"


def test_csv_upload_and_parquet_artifact(client):
    lines = ["t,signal"] + [f"{i * 0.1},{i * 0.5 + 1.0}" for i in range(220)]
    csv_bytes = "\n".join(lines).encode("utf-8")
    res = client.post(
        "/api/v1/observations/upload",
        files={"file": ("ramp_220.csv", csv_bytes, "text/csv")},
        data={"title": "Uploaded Ramp 220", "origin_class": "synthetic", "units": "V"},
    )
    assert res.status_code == 200
    obs = res.json()
    assert obs["data_type"] == "time_series"
    assert len(obs["raw_payload"]["values"]) == 220
    assert obs["artifact_path"].endswith(".parquet")


def test_synthetic_generator_endpoint(client):
    res = client.post(
        "/api/v1/datasets/synthetic/generate",
        json={"generator_id": "pisano_fibonacci_mod", "params": {"n": 80, "mod": 17}},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["origin_class"] == "synthetic"
    assert data["data_type"] == "sequence"
