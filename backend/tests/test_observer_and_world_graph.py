"""Tests for Observer permission gating and World Graph endpoints."""

from __future__ import annotations


def test_observer_permission_gate_and_audit(client):
    # External web is disabled by default -> must deny
    denied = client.post(
        "/api/v1/observer/command",
        json={"command": "web: search recent papers", "observation_id": "obs_oscillator"},
    )
    assert denied.status_code == 200
    assert denied.json()["allowed"] is False
    assert denied.json()["permission_required"] == "can_query_external_web"

    # Local experiment suggestion is enabled by default -> must allow
    allowed = client.post(
        "/api/v1/observer/command",
        json={"command": "suggest experiments", "observation_id": "obs_oscillator"},
    )
    assert allowed.status_code == 200
    assert allowed.json()["allowed"] is True
    assert len(allowed.json()["recommendations"]) >= 1

    # Audit log must record both
    state = client.get("/api/v1/observer/state").json()
    assert len(state["audit_log"]) >= 2


def test_world_graph_read_and_create(client):
    wg = client.get("/api/v1/world-graph")
    assert wg.status_code == 200
    assert len(wg.json()["world_events"]) >= 5

    ev = client.post(
        "/api/v1/world-graph/events",
        json={
            "title": "Bandt & Pompe Permutation Entropy (2002)",
            "entity_type": "publication",
            "domain": "nonlinear_dynamics",
            "summary": "Fast symbolic ordinal pattern complexity measure for time-series.",
            "occurred_at": "2002-04-29",
            "country": "Germany",
            "organization": "University of Greifswald",
            "tags": ["entropy", "time_series"],
        },
    )
    assert ev.status_code == 200
    ev_id = ev.json()["id"]

    rel = client.post(
        "/api/v1/world-graph/relationships",
        json={
            "source_type": "world_event",
            "source_id": ev_id,
            "target_type": "observation",
            "target_id": "obs_logistic",
            "relation_type": "measures_complexity",
        },
    )
    assert rel.status_code == 200
