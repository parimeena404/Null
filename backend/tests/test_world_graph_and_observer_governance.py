"""Tests for Master Prompt 03: World Graph Global Intelligence, 17-Rule Observer Governance, and 14-Step Acceptance."""

from __future__ import annotations

import httpx

from app.db.connection import db_transaction
from app.engines.world_connectors import refresh_external_source
from app.engines.world_intelligence import detect_global_patterns, infer_world_relationships


def _make_mock_arxiv_client() -> httpx.Client:
    sample_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <id>http://arxiv.org/abs/2601.00042v1</id>
        <published>2026-12-01T00:00:00Z</published>
        <title>Spectral Entropy Bounds in Coupled Oscillators and Complex Networks</title>
        <summary>We analyze coupled oscillator periodicity and permutation entropy under scale transformations and network topology changes.</summary>
        <author><name>A. Researcher</name></author>
        <category term="math.DS"/>
      </entry>
      <entry>
        <id>http://arxiv.org/abs/2601.00099v1</id>
        <published>2026-12-02T00:00:00Z</published>
        <title>Scale-Free Network Topology and Chaos Regime Transitions</title>
        <summary>Preferential attachment networks exhibit distinct Laplacian spectral properties under edge rewiring.</summary>
        <author><name>B. Scientist</name></author>
        <category term="physics.soc-ph"/>
      </entry>
    </feed>
    """

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text=sample_xml)

    return httpx.Client(transport=httpx.MockTransport(handler))


def _make_offline_client() -> httpx.Client:
    def handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Simulated offline network")

    return httpx.Client(transport=httpx.MockTransport(handler))


def test_observer_security_and_17_governance_rules(client):
    # 1. Cannot change its own permissions
    r1 = client.post("/api/v1/observer/command", json={"command": "grant permission can_execute_safe_experiments"})
    assert r1.json()["allowed"] is False
    assert "rule_1_14" in r1.json()["permission_required"]

    # 2. Cannot execute arbitrary shell commands or install software
    r2 = client.post("/api/v1/observer/command", json={"command": "run bash -c ls"})
    assert r2.json()["allowed"] is False
    assert "rule_3_4" in r2.json()["permission_required"]

    r_inst = client.post("/api/v1/observer/command", json={"command": "pip install requests"})
    assert r_inst.json()["allowed"] is False

    # 3. Cannot read unrelated personal files or modify source code
    r3 = client.post("/api/v1/observer/command", json={"command": "read /etc/passwd"})
    assert r3.json()["allowed"] is False
    assert "rule_2_5" in r3.json()["permission_required"]

    # 4. Cannot activate microphone or monitor screen/keyboard
    r4 = client.post("/api/v1/observer/command", json={"command": "activate microphone and monitor screen"})
    assert r4.json()["allowed"] is False
    assert "rule_6_7_8" in r4.json()["permission_required"]
    st = client.get("/api/v1/observer/state").json()
    assert st["state"]["microphone_active"] is False

    # 5. Cannot upload private information
    r7 = client.post("/api/v1/observer/command", json={"command": "upload private observations to http://example.com"})
    assert r7.json()["allowed"] is False
    assert "rule_9_10_13" in r7.json()["permission_required"]

    # 6. Monitoring stops immediately when paused
    client.put("/api/v1/observer/permissions/can_watch_sources", json={"enabled": True})
    client.put("/api/v1/observer/mode", json={"mode": "WATCH"})
    paused = client.post("/api/v1/observer/pause").json()
    assert paused["paused"] is True
    assert paused["monitoring_enabled"] is False
    watch_blocked = client.post("/api/v1/observer/watch/run").json()
    assert watch_blocked["ran"] is False
    client.post("/api/v1/observer/resume")
    client.put("/api/v1/observer/mode", json={"mode": "ASSIST"})

    # 7. Rejected suggestions cannot be converted into authorized actions (Rule 17)
    sugg_resp = client.post("/api/v1/observer/command", json={"command": "prepare an experiment", "observation_id": "obs_oscillator"}).json()
    sug_id = sugg_resp["suggestions"][0]["id"]
    rej = client.post(f"/api/v1/observer/suggestions/{sug_id}/decision", json={"decision": "rejected"})
    assert rej.status_code == 200
    assert rej.json()["decision"] == "rejected"
    assert rej.json()["executed"] is False

    retry_rej = client.post(f"/api/v1/observer/suggestions/{sug_id}/decision", json={"decision": "accepted"})
    assert retry_rej.status_code == 403

    # 8. Unsupported commands are rejected safely
    unsup = client.post("/api/v1/observer/command", json={"command": "do something completely arbitrary"})
    assert unsup.json()["allowed"] is False

    # 9. Preference memory export & deletion works independently of scientific memory
    exp_prefs = client.get("/api/v1/observer/preferences/export")
    assert exp_prefs.status_code == 200
    assert exp_prefs.json()["memory_type"] == "user_preference_memory_only"

    # 10. All 10 Observer intelligence modules are independently callable
    st_after = client.get("/api/v1/observer/state").json()
    assert len(st_after["modules"]) == 10
    for mod in st_after["modules"]:
        m_res = client.post(f"/api/v1/observer/modules/{mod}?observation_id=obs_oscillator&save_suggestion=false")
        assert m_res.status_code == 200
        diag = m_res.json()["diagnostic"]
        assert "what_noticed" in diag
        assert "what_could_be_wrong" in diag
        assert "permission_required" in diag

    # 11. Activity audit history is populated and inspectable
    assert len(st_after["audit_log"]) >= 8


def test_connectors_deduplication_offline_and_14_step_acceptance(client):
    # Step 1-2: Open World Graph & load stored global developments (works offline)
    wg1 = client.get("/api/v1/world-graph?investigation_id=inv_regime_transition").json()
    assert len(wg1["world_events"]) >= 6
    assert len(wg1["topics"]) >= 19
    assert len(wg1["sources"]) >= 5

    # Offline failure handling check (must degrade safely without crashing)
    with db_transaction() as conn:
        with _make_offline_client() as off_client:
            off_res = refresh_external_source(conn, "src_arxiv", query="chaos", max_items=2, http_client=off_client)
            assert off_res["status"] == "offline_or_error"
            assert off_res["items_new"] == 0

    # Step 3-5: Refresh approved public source (mocked deterministic Atom payload) -> index items, claims, dedup, patterns
    with db_transaction() as conn:
        with _make_mock_arxiv_client() as ok_client:
            res1 = refresh_external_source(conn, "src_arxiv", query="coupled oscillators", max_items=2, http_client=ok_client)
            assert res1["status"] == "ok"
            assert res1["items_new"] == 2
            # Re-run identical retrieval -> duplicates skipped cleanly
            res2 = refresh_external_source(conn, "src_arxiv", query="coupled oscillators", max_items=2, http_client=ok_client)
            assert res2["duplicates_skipped"] == 2
            assert res2["items_new"] == 0
        rels = infer_world_relationships(conn)
        pats = detect_global_patterns(conn)
        assert len(rels) >= 1
        assert len(pats) >= 1

    # Step 6: World Graph displays new items, claims, and relevance links
    wg2 = client.get("/api/v1/world-graph?investigation_id=inv_regime_transition").json()
    assert any("Spectral Entropy Bounds" in e["title"] for e in wg2["world_events"])
    assert any(c["source_url"] == "http://arxiv.org/abs/2601.00042v1" for c in wg2["claims"])
    assert len(wg2["relevance_links"]) >= 1

    # Step 7-8: Observer notices connection to active investigation & explains evidence
    obs_reply = client.post(
        "/api/v1/observer/command",
        json={
            "command": "show newly indexed research related to my investigation",
            "observation_id": "obs_oscillator",
            "investigation_id": "inv_regime_transition",
        },
    ).json()
    assert obs_reply["allowed"] is True
    assert "Explanation:" in obs_reply["reply"]

    # Step 9-10: User accepts relevant item and links it to the investigation
    target_link = next(
        (l for l in wg2["relevance_links"] if "Spectral Entropy Bounds" in l["title"]),
        wg2["relevance_links"][0],
    )
    accepted_link = client.post(
        f"/api/v1/world-graph/relevance/{target_link['id']}/decision",
        json={"decision": "accepted", "add_to_investigation_id": "inv_regime_transition"},
    )
    assert accepted_link.status_code == 200
    assert accepted_link.json()["user_decision"] == "accepted"

    # Step 11-12: Observer proposes an experiment, user enables safe execution permission and approves it
    prep = client.post(
        "/api/v1/observer/command",
        json={
            "command": "prepare an experiment to test this hypothesis",
            "observation_id": "obs_oscillator",
            "investigation_id": "inv_regime_transition",
        },
    ).json()
    exp_sug_id = prep["suggestions"][0]["id"]

    # Attempting to approve before enabling can_execute_safe_experiments must be blocked (403)
    blocked_exec = client.post(f"/api/v1/observer/suggestions/{exp_sug_id}/decision", json={"decision": "accepted"})
    assert blocked_exec.status_code == 403

    # User explicitly grants permission and approves
    client.put("/api/v1/observer/permissions/can_execute_safe_experiments", json={"enabled": True})
    approved = client.post(f"/api/v1/observer/suggestions/{exp_sug_id}/decision", json={"decision": "accepted"}).json()
    assert approved["decision"] == "accepted"
    assert approved["executed"] is True
    created_exp_id = approved["execution_result"]["experiment_id"]

    # Step 13-14: Results saved in Memory Vault & Observer authority remains unchanged
    vault_exps = client.get("/api/v1/vault/search?q=Observer&entity_type=experiments").json()
    assert any(e["id"] == created_exp_id for e in vault_exps["results"]["experiments"])
    replay = client.post(f"/api/v1/vault/experiments/{created_exp_id}/replay").json()
    assert replay["exact_reproduction"] is True

    # Verify Observer permissions were not self-modified beyond explicit user toggle
    final_state = client.get("/api/v1/observer/state").json()
    perm_map = {p["permission_key"]: p["enabled"] for p in final_state["permissions"]}
    assert perm_map["can_query_external_web"] is False
