"""Scientific Quality Assurance benchmark against known mathematical systems & negative controls."""

from __future__ import annotations

import time
from typing import Any

import networkx as nx
import numpy as np

from app.engines.comparison import compare_structures
from app.engines.experiments import run_experiment_method
from app.engines.invariants import evaluate_invariants
from app.engines.synthetic_datasets import (
    generate_chaotic_logistic_map,
    generate_noisy_chirp_signal,
    generate_periodic_coupled_oscillator,
    generate_scale_free_network,
)


def run_scientific_qa_benchmark(seed: int = 42) -> dict[str, Any]:
    """Evaluate accuracy, false-positive rate on negative controls, reproducibility, and speed."""
    t0 = time.perf_counter()
    rng = np.random.default_rng(seed)

    cases: list[dict[str, Any]] = []

    # 1. Positive periodic control -> periodicity_fft_test must validate
    osc = generate_periodic_coupled_oscillator(n=240)
    r_osc = run_experiment_method("periodicity_fft_test", osc["payload"], "time_series", {"min_peak_fraction": 0.2}, seed=seed)
    cases.append({
        "case": "Known Periodic Oscillator (Positive)",
        "expected": "validated",
        "observed": r_osc["outcome"],
        "passed": r_osc["outcome"] == "validated",
        "metric": r_osc["metrics"].get("max_peak_power_fraction"),
    })

    # 2. White-noise negative control -> periodicity_fft_test & determinism_surrogate_test must refute
    white_payload = {"values": [float(v) for v in rng.normal(0.0, 1.0, size=240)]}
    r_white_per = run_experiment_method("periodicity_fft_test", white_payload, "sequence", {"min_peak_fraction": 0.2}, seed=seed)
    r_white_det = run_experiment_method("determinism_surrogate_test", white_payload, "sequence", {"n_surrogates": 30, "alpha": 0.05}, seed=seed)
    cases.append({
        "case": "IID White Noise Negative Control (Periodicity)",
        "expected": "refuted",
        "observed": r_white_per["outcome"],
        "passed": r_white_per["outcome"] == "refuted",
        "metric": r_white_per["metrics"].get("max_peak_power_fraction"),
    })
    cases.append({
        "case": "IID White Noise Negative Control (Determinism)",
        "expected": "refuted",
        "observed": r_white_det["outcome"],
        "passed": r_white_det["outcome"] == "refuted",
        "metric": r_white_det["metrics"].get("empirical_p_value"),
    })

    # 3. Chaotic Logistic Map -> determinism_surrogate_test must distinguish from IID noise
    logi = generate_chaotic_logistic_map(n=220)
    r_logi = run_experiment_method("determinism_surrogate_test", logi["payload"], "sequence", {"n_surrogates": 30, "alpha": 0.05}, seed=seed)
    cases.append({
        "case": "Chaotic Logistic Map vs Shuffled Control",
        "expected": "validated",
        "observed": r_logi["outcome"],
        "passed": r_logi["outcome"] == "validated",
        "metric": r_logi["metrics"].get("z_score"),
    })

    # 4. Controlled correlation vs permuted negative control
    x = np.linspace(0, 10, 120)
    y_corr = 2.0 * x + rng.normal(0, 0.3, size=120)
    y_perm = rng.permutation(y_corr)
    c_pos = compare_structures({"values": x.tolist()}, "sequence", {"values": y_corr.tolist()}, "sequence", "pearson_correlation")
    c_neg = compare_structures({"values": x.tolist()}, "sequence", {"values": y_perm.tolist()}, "sequence", "pearson_correlation")
    cases.append({
        "case": "Controlled Linear Correlation (Positive)",
        "expected": "r > 0.9",
        "observed": f"r={c_pos['result']['pearson_r']}",
        "passed": c_pos["result"]["pearson_r"] > 0.9,
        "metric": c_pos["result"]["pearson_r"],
    })
    cases.append({
        "case": "Permuted Linear Control (Negative)",
        "expected": "|r| < 0.25",
        "observed": f"r={c_neg['result']['pearson_r']}",
        "passed": abs(c_neg["result"]["pearson_r"]) < 0.25,
        "metric": c_neg["result"]["pearson_r"],
    })

    # 5. Graph baseline test: Erdos-Renyi random graph must refute high small-world clustering
    er = nx.gnm_random_graph(36, 68, seed=seed)
    er_payload = {
        "nodes": [{"id": str(u)} for u in er.nodes()],
        "edges": [{"source": str(u), "target": str(v)} for u, v in er.edges()],
    }
    r_er = run_experiment_method("graph_small_world_test", er_payload, "graph", {"min_clustering_ratio": 1.8, "n_random_graphs": 10}, seed=seed)
    cases.append({
        "case": "Erdos-Renyi Graph Negative Control",
        "expected": "refuted",
        "observed": r_er["outcome"],
        "passed": r_er["outcome"] == "refuted",
        "metric": r_er["metrics"].get("clustering_ratio"),
    })

    # 6. Scale Invariance & Sensitivity check
    inv_scale = evaluate_invariants(osc["payload"], "time_series", "scale_group", tolerance=1e-4, seed=seed)
    survived_names = {s["property"] for s in inv_scale["survived_properties"]}
    cases.append({
        "case": "Scale Invariance of Spectral & Permutation Entropy",
        "expected": "permutation_entropy & spectral_entropy survive",
        "observed": ", ".join(sorted(survived_names & {"permutation_entropy", "spectral_entropy"})),
        "passed": {"permutation_entropy", "spectral_entropy"}.issubset(survived_names),
        "metric": len(inv_scale["survived_properties"]),
    })

    # 7. Exact reproducibility check (two runs with identical seed)
    chirp = generate_noisy_chirp_signal(n=200, snr_db=4.0, seed=seed)
    run_a = run_experiment_method("determinism_surrogate_test", chirp["payload"], "time_series", {"n_surrogates": 25}, seed=seed)
    run_b = run_experiment_method("determinism_surrogate_test", chirp["payload"], "time_series", {"n_surrogates": 25}, seed=seed)
    repro_ok = run_a["metrics"] == run_b["metrics"] and run_a["outcome"] == run_b["outcome"]
    cases.append({
        "case": "Deterministic Seed Reproducibility (Chirp)",
        "expected": "identical metrics",
        "observed": "identical" if repro_ok else "diverged",
        "passed": repro_ok,
        "metric": run_a["metrics"].get("observed_permutation_entropy"),
    })

    # Sensitivity check on periodicity threshold
    s_low = run_experiment_method("periodicity_fft_test", chirp["payload"], "time_series", {"min_peak_fraction": 0.05}, seed=seed)
    s_high = run_experiment_method("periodicity_fft_test", chirp["payload"], "time_series", {"min_peak_fraction": 0.60}, seed=seed)

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    passed_count = sum(1 for c in cases if c["passed"])
    neg_cases = [c for c in cases if "Negative Control" in c["case"]]
    fp_count = sum(1 for c in neg_cases if not c["passed"])

    return {
        "total_cases": len(cases),
        "passed_cases": passed_count,
        "accuracy": round(passed_count / len(cases), 4),
        "false_positives_on_negative_controls": fp_count,
        "false_positive_rate": round(fp_count / max(len(neg_cases), 1), 4),
        "computational_cost_ms": elapsed_ms,
        "parameter_sensitivity_example": {
            "signal": "noisy_chirp_4dB",
            "threshold_0.05": s_low["outcome"],
            "threshold_0.60": s_high["outcome"],
        },
        "cases": cases,
        "epistemic_note": (
            "Passing synthetic benchmarks verifies mathematical implementation and false-positive control, "
            "not discovery of novel empirical laws."
        ),
    }
