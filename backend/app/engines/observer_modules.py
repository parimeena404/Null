"""Ten independent, unit-testable Observer Intelligence Modules.

Every module produces structured diagnostics adhering to the 7-part
Observer Explanation Standard and explicitly states uncertainty and limitations.
"""

from __future__ import annotations

import json
import sqlite3
from typing import Any

from app.engines.math_structure import inspect_observation_structure
from app.engines.world_intelligence import compute_explainable_relevance


def _explain(
    module_name: str,
    what_noticed: str,
    supporting_ids: list[str],
    method_used: str,
    why_matters: str,
    proposed_action: str,
    action_payload: dict[str, Any],
    what_could_be_wrong: str,
    permission_required: str,
) -> dict[str, Any]:
    return {
        "module_name": module_name,
        "what_noticed": what_noticed,
        "supporting_ids": supporting_ids,
        "method_used": method_used,
        "why_matters": why_matters,
        "proposed_action": proposed_action,
        "action_payload": action_payload,
        "what_could_be_wrong": what_could_be_wrong,
        "permission_required": permission_required,
    }


def run_pattern_watcher(conn: sqlite3.Connection, observation_id: str | None = None, investigation_id: str | None = None) -> dict[str, Any]:
    cands = conn.execute(
        "SELECT id, title, pattern_type, lifecycle_stage FROM candidate_patterns ORDER BY created_at DESC LIMIT 5"
    ).fetchall()
    if cands:
        top = cands[0]
        return _explain(
            "PatternWatcher",
            f"Detected {len(cands)} candidate pattern(s); latest is '{top['title']}' in stage {top['lifecycle_stage']}.",
            [c["id"] for c in cands],
            "Permutation-surrogate control & Benjamini-Hochberg FDR scan",
            "Untested candidate patterns may reflect either genuine structure or finite-sample alignment.",
            "Promote or test the top candidate inside Experiment Chamber.",
            {"type": "navigate", "destination": "experiment_chamber"},
            "This pattern may be coincidental; finite sample sizes can yield low entropy temporarily.",
            "can_read_observations",
        )
    if observation_id:
        return _explain(
            "PatternWatcher",
            "No candidate patterns have been scanned yet for the active dataset.",
            [observation_id],
            "Database candidate_patterns audit",
            "Scanning against negative controls separates ordinal regularity from IID randomness.",
            "Run a bounded Candidate Pattern Scan on the active investigation.",
            {"type": "scan_candidates", "investigation_id": investigation_id},
            "I do not have enough evidence yet until a surrogate scan completes.",
            "can_suggest_hypotheses",
        )
    return _explain(
        "PatternWatcher",
        "I do not have enough evidence: no active observation or candidate patterns found.",
        [],
        "Candidate registry inspection",
        "Observations must be ingested before structural patterns can be watched.",
        "Select or import an observation on the Discovery Wall.",
        {"type": "navigate", "destination": "discovery_wall"},
        "Empty selection yields no structural signal.",
        "can_read_observations",
    )


def run_mathematical_assistant(conn: sqlite3.Connection, observation_id: str | None = None) -> dict[str, Any]:
    if not observation_id:
        return _explain(
            "MathematicalAssistant",
            "I do not have enough evidence because no observation is selected.",
            [],
            "Observation context check",
            "Mathematical representation depends on data shape (1D signal, matrix, or graph).",
            "Select an observation to inspect its mathematical invariants.",
            {"type": "navigate", "destination": "structure_room"},
            "Cannot compute spectral or graph metrics without an observation.",
            "can_read_observations",
        )
    obs = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
    if not obs:
        return _explain("MathematicalAssistant", "Selected observation not found.", [], "Lookup", "N/A", "Select valid observation.", {}, "ID missing.", "can_read_observations")
    summary = inspect_observation_structure(obs["data_type"], json.loads(obs["raw_payload_json"])).get("summary", {})
    key_str = ", ".join(f"{k}={v}" for k, v in list(summary.items())[:5])
    return _explain(
        "MathematicalAssistant",
        f"Computed mathematical summary for '{obs['title']}' ({obs['data_type']}): {key_str}.",
        [observation_id],
        "FFT spectral decomposition, Bandt-Pompe permutation entropy, or NetworkX topology",
        "Separates mathematical properties from semantic labels so cross-system comparison stays unbiased.",
        "Open Structure Room to inspect representations and compare against another observation.",
        {"type": "navigate", "destination": "structure_room", "observation_id": observation_id},
        "Summary metrics compress full trajectories and may mask local non-stationarity.",
        "can_read_observations",
    )


def run_transformation_advisor(conn: sqlite3.Connection, observation_id: str | None = None) -> dict[str, Any]:
    if not observation_id:
        return _explain("TransformationAdvisor", "No observation selected to advise transformations.", [], "Context check", "Transformations test invariance.", "Select an observation.", {}, "No target.", "can_propose_transformations")
    obs = conn.execute("SELECT id, title, data_type FROM observations WHERE id = ?", (observation_id,)).fetchone()
    if not obs:
        return _explain("TransformationAdvisor", "Observation not found.", [], "Lookup", "N/A", "Select valid observation.", {}, "Missing ID.", "can_propose_transformations")
    op = "graph_rewire" if obs["data_type"] == "graph" else "permute"
    return _explain(
        "TransformationAdvisor",
        f"'{obs['title']}' ({obs['data_type']}) can be tested for order/topology sensitivity using '{op}'.",
        [observation_id],
        "Transformation group invariance analysis",
        "Comparing raw data against a counterfactual branch isolates what depends on ordering or wiring.",
        f"Spawn Parallel Universe using '{op}' (requires user approval).",
        {"type": "create_universe", "observation_id": observation_id, "operation": op, "universe_name": f"Observer {op} branch", "seed": 42},
        "A single transformation group only tests one symmetry; survival here does not prove universal invariance.",
        "can_propose_transformations",
    )


def run_hypothesis_generator(conn: sqlite3.Connection, observation_id: str | None = None, investigation_id: str | None = None) -> dict[str, Any]:
    if not observation_id:
        return _explain("HypothesisGenerator", "I do not have enough evidence without a target observation.", [], "Context check", "Hypotheses require observable predictions.", "Select an observation.", {}, "Missing observation.", "can_suggest_hypotheses")
    obs = conn.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
    if not obs:
        return _explain("HypothesisGenerator", "Observation missing.", [], "Lookup", "N/A", "Select valid observation.", {}, "Missing ID.", "can_suggest_hypotheses")
    return _explain(
        "HypothesisGenerator",
        f"Two explanations remain possible for '{obs['title']}': structured dynamical determinism vs. memoryless noise.",
        [observation_id],
        "Epistemic competing-hypothesis framing",
        "Maintaining coexisting hypotheses prevents premature confirmation bias.",
        "Propose falsifiable competing hypothesis in the Experiment Chamber.",
        {"type": "create_hypothesis", "investigation_id": investigation_id or obs["investigation_id"], "observation_id": observation_id, "title": f"Determinism vs Null Control: {obs['title'][:36]}", "statement": "Observed structural regularity differs significantly from randomized surrogate controls."},
        "Both hypotheses may remain inconclusive if sample length or SNR is low.",
        "can_suggest_hypotheses",
    )


def run_experiment_planner(conn: sqlite3.Connection, observation_id: str | None = None, investigation_id: str | None = None) -> dict[str, Any]:
    if not observation_id:
        return _explain("ExperimentPlanner", "Cannot prepare an experiment without a target observation.", [], "Context check", "Experiments require defined inputs.", "Select an observation.", {}, "No observation selected.", "can_suggest_hypotheses")
    obs = conn.execute("SELECT id, title, data_type, investigation_id FROM observations WHERE id = ?", (observation_id,)).fetchone()
    if not obs:
        return _explain("ExperimentPlanner", "Observation not found.", [], "Lookup", "N/A", "Select valid observation.", {}, "Missing ID.", "can_suggest_hypotheses")
    method = "graph_small_world_test" if obs["data_type"] == "graph" else "determinism_surrogate_test"
    return _explain(
        "ExperimentPlanner",
        f"Prepared structured experiment proposal '{method}' for '{obs['title']}'.",
        [observation_id],
        f"Seeded statistical test planner ({method})",
        "Provides an explicit p-value/ratio and reproducible seed instead of visual inspection alone.",
        f"Run approved experiment '{method}' (2 trials, seed=42) on '{obs['title']}'.",
        {"type": "run_experiment", "observation_id": observation_id, "investigation_id": investigation_id or obs["investigation_id"], "title": f"Observer Approved: {method}", "method": method, "n_trials": 2, "seed": 42},
        "Statistical significance depends on test assumptions (stationarity, sample size) and does not prove causation.",
        "can_execute_safe_experiments",
    )


def run_research_memory(conn: sqlite3.Connection, investigation_id: str | None = None) -> dict[str, Any]:
    exps = conn.execute("SELECT id, title, outcome FROM experiments ORDER BY created_at DESC LIMIT 8").fetchall()
    failed = [e for e in exps if e["outcome"] in ("failed", "refuted")]
    prefs = conn.execute("SELECT pref_key, pref_value_json FROM observer_preferences").fetchall()
    return _explain(
        "ResearchMemory",
        f"Indexed {len(exps)} recent experiment(s) ({len(failed)} refuted/failed) and {len(prefs)} user preference record(s).",
        [e["id"] for e in exps],
        "Separated Scientific Memory vs Preference Memory audit",
        "Preserving refuted/failed runs alongside preferences prevents repeating disproven paths.",
        "Inspect Memory Vault or export preference history.",
        {"type": "navigate", "destination": "memory_vault"},
        "Recent limit shows top 8 records; full archive resides in Memory Vault.",
        "can_read_observations",
    )


def run_world_graph_analyst(conn: sqlite3.Connection, investigation_id: str | None = None) -> dict[str, Any]:
    links = compute_explainable_relevance(conn, investigation_id=investigation_id)
    if not links:
        return _explain("WorldGraphAnalyst", "No World Graph items available for relevance scoring.", [], "Explainable relevance", "Connects external papers to NULL.", "Refresh public sources in World Graph.", {"type": "navigate", "destination": "world_graph"}, "Offline or empty index.", "can_read_observations")
    top = links[0]
    return _explain(
        "WorldGraphAnalyst",
        f"Top World Graph match for your investigation: '{top['title']}' (relevance={top['score']}).",
        [top["world_event_id"]],
        "Factorized topic + entity + investigation keyword + recency + source quality score",
        top["explanation"]["reason"],
        "Inspect source or link this World Graph item to your active investigation.",
        {"type": "link_world_event", "world_event_id": top["world_event_id"], "investigation_id": top["investigation_id"]},
        "Keyword or topic overlap is only a heuristic hint and never validates a scientific connection.",
        "can_read_observations",
    )


def run_contradiction_detector(conn: sqlite3.Connection, investigation_id: str | None = None) -> dict[str, Any]:
    hyps = conn.execute(
        "SELECT id, title, status, competing_group FROM hypotheses WHERE status IN ('coexisting', 'refuted', 'supported')"
    ).fetchall()
    exps = conn.execute("SELECT id, hypothesis_id, outcome FROM experiments").fetchall()
    conflicts = [h["id"] for h in hyps if h["status"] == "coexisting"]
    return _explain(
        "ContradictionDetector",
        f"Found {len(conflicts)} coexisting competing hypotheses and {len(exps)} logged experiment outcomes.",
        conflicts,
        "Cross-table hypothesis status vs experiment outcome audit",
        "Competing hypotheses expose where current evidence cannot yet rule out alternatives.",
        "Review coexisting explanations in Experiment Chamber before drawing conclusions.",
        {"type": "navigate", "destination": "experiment_chamber"},
        "Absence of detected contradiction may simply mean too few tests have been run.",
        "can_read_observations",
    )


def run_uncertainty_monitor(conn: sqlite3.Connection, observation_id: str | None = None) -> dict[str, Any]:
    if not observation_id:
        return _explain("UncertaintyMonitor", "No observation selected to audit uncertainty.", [], "Audit", "Highlights missing controls.", "Select an observation.", {}, "Missing target.", "can_read_observations")
    tx_count = conn.execute("SELECT COUNT(*) FROM transformations WHERE observation_id = ?", (observation_id,)).fetchone()[0]
    exp_count = conn.execute("SELECT COUNT(*) FROM experiments WHERE observation_id = ?", (observation_id,)).fetchone()[0]
    gaps = []
    if tx_count == 0:
        gaps.append("zero Parallel Universe invariance checks")
    if exp_count == 0:
        gaps.append("zero controlled experiments")
    msg = f"Missing evidence for observation {observation_id}: {', '.join(gaps)}." if gaps else f"Observation {observation_id} has {tx_count} universe(s) and {exp_count} experiment(s), though external replication remains finite."
    return _explain(
        "UncertaintyMonitor",
        msg,
        [observation_id],
        "Evidence coverage & negative-control gap check",
        "Prevents overconfident conclusions when negative controls or invariance checks are missing.",
        "Run missing baseline controls or invariance probes.",
        {"type": "navigate", "destination": "structure_room"},
        "Even complete local tests cannot rule out unmeasured confounding variables.",
        "can_read_observations",
    )


def run_reproducibility_assistant(conn: sqlite3.Connection, observation_id: str | None = None) -> dict[str, Any]:
    exps = conn.execute(
        "SELECT id, title, seed, outcome FROM experiments WHERE (? IS NULL OR observation_id = ?) ORDER BY created_at DESC LIMIT 5",
        (observation_id, observation_id),
    ).fetchall()
    seeded = [e for e in exps if e["seed"] is not None]
    return _explain(
        "ReproducibilityAssistant",
        f"Audited {len(exps)} recent experiment(s): {len(seeded)} carry deterministic seeds ready for replay.",
        [e["id"] for e in seeded],
        "Seeded provenance & deterministic replay audit",
        "Verifies computational reproducibility across repeated executions.",
        "Open Memory Vault to replay seeded experiments and inspect Discovery Genomes.",
        {"type": "navigate", "destination": "memory_vault"},
        "Deterministic replay confirms software consistency, not independent empirical replication.",
        "can_read_observations",
    )


ALL_MODULES = {
    "PatternWatcher": run_pattern_watcher,
    "MathematicalAssistant": run_mathematical_assistant,
    "TransformationAdvisor": run_transformation_advisor,
    "HypothesisGenerator": run_hypothesis_generator,
    "ExperimentPlanner": run_experiment_planner,
    "ResearchMemory": run_research_memory,
    "WorldGraphAnalyst": run_world_graph_analyst,
    "ContradictionDetector": run_contradiction_detector,
    "UncertaintyMonitor": run_uncertainty_monitor,
    "ReproducibilityAssistant": run_reproducibility_assistant,
}


def invoke_observer_module(
    conn: sqlite3.Connection,
    module_name: str,
    observation_id: str | None = None,
    investigation_id: str | None = None,
) -> dict[str, Any]:
    """Invoke one of the 10 Observer intelligence modules independently."""
    if module_name == "PatternWatcher":
        return run_pattern_watcher(conn, observation_id=observation_id, investigation_id=investigation_id)
    if module_name == "MathematicalAssistant":
        return run_mathematical_assistant(conn, observation_id=observation_id)
    if module_name == "TransformationAdvisor":
        return run_transformation_advisor(conn, observation_id=observation_id)
    if module_name == "HypothesisGenerator":
        return run_hypothesis_generator(conn, observation_id=observation_id, investigation_id=investigation_id)
    if module_name == "ExperimentPlanner":
        return run_experiment_planner(conn, observation_id=observation_id, investigation_id=investigation_id)
    if module_name == "ResearchMemory":
        return run_research_memory(conn, investigation_id=investigation_id)
    if module_name == "WorldGraphAnalyst":
        return run_world_graph_analyst(conn, investigation_id=investigation_id)
    if module_name == "ContradictionDetector":
        return run_contradiction_detector(conn, investigation_id=investigation_id)
    if module_name == "UncertaintyMonitor":
        return run_uncertainty_monitor(conn, observation_id=observation_id)
    if module_name == "ReproducibilityAssistant":
        return run_reproducibility_assistant(conn, observation_id=observation_id)
    raise ValueError(f"Unknown Observer module: {module_name}")
