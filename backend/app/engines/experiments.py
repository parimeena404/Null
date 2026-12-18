"""Reproducible scientific experiment runner (Experiment Chamber)."""

from __future__ import annotations

import platform
import sys
from typing import Any

import networkx as nx
import numpy as np

from app.engines import _stats as stats
from app.engines.math_structure import compute_permutation_entropy, extract_1d_series


EXPERIMENT_METHODS = [
    {
        "id": "periodicity_fft_test",
        "label": "Spectral Periodicity Concentration Test",
        "description": "Tests whether dominant FFT harmonic power significantly exceeds a flat white-noise spectrum.",
        "default_params": {"min_peak_fraction": 0.20},
    },
    {
        "id": "trend_mann_kendall_test",
        "label": "Kendall Non-Parametric Monotonic Trend Test",
        "description": "Tests for statistically significant monotonic upward or downward drift without normality assumptions.",
        "default_params": {"alpha": 0.05},
    },
    {
        "id": "normality_shapiro_test",
        "label": "Shapiro-Wilk Gaussian Distribution Test",
        "description": "Evaluates whether observed values conform to a normal distribution.",
        "default_params": {"alpha": 0.05},
    },
    {
        "id": "determinism_surrogate_test",
        "label": "Permutation Entropy vs Shuffled Surrogates",
        "description": "Compares permutation entropy against N seeded random permutations to distinguish deterministic structure from IID noise.",
        "default_params": {"n_surrogates": 50, "alpha": 0.05},
    },
    {
        "id": "linear_fit_residual_test",
        "label": "Linear Model R² & Residual Check",
        "description": "Fits ordinary least squares regression and evaluates explained variance threshold.",
        "default_params": {"min_r2": 0.50},
    },
    {
        "id": "graph_small_world_test",
        "label": "Graph Clustering vs Erdős-Rényi Baseline",
        "description": "Tests whether a network has significantly higher clustering than an equivalent random Erdős-Rényi graph.",
        "default_params": {"min_clustering_ratio": 1.5, "n_random_graphs": 15},
    },
]


def run_experiment_method(
    method: str,
    payload: dict[str, Any],
    data_type: str,
    parameters: dict[str, Any] | None = None,
    seed: int = 42,
    comparison_payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Execute a reproducible scientific experiment and return metrics, outcome, and provenance."""
    params = dict(parameters or {})
    repro = {
        "seed": seed,
        "python_version": sys.version.split()[0],
        "numpy_version": np.__version__,
        "platform": platform.system(),
    }

    try:
        if method == "graph_small_world_test":
            if data_type != "graph" and "nodes" not in payload:
                return _failed_result(
                    "Method graph_small_world_test requires a graph observation.", repro
                )
            return _run_graph_small_world(payload, params, seed, repro)

        xs, vals = extract_1d_series(payload)
        if len(vals) < 6:
            return _failed_result("At least 6 data points are required to run this test.", repro)

        if method == "periodicity_fft_test":
            min_frac = float(params.get("min_peak_fraction", 0.20))
            centered = vals - np.mean(vals)
            power = np.abs(np.fft.rfft(centered))[1:] ** 2
            total_p = float(np.sum(power))
            if total_p <= 1e-15:
                return _failed_result("Signal has zero AC variance; spectral periodicity undefined.", repro)
            max_frac = float(np.max(power) / total_p)
            top2_frac = float(np.sum(np.sort(power)[-2:]) / total_p) if len(power) >= 2 else max_frac
            validated = max_frac >= min_frac or top2_frac >= min(0.95, min_frac * 1.8)
            outcome = "validated" if validated else "refuted"
            metrics = {
                "max_peak_power_fraction": round(max_frac, 6),
                "top2_power_fraction": round(top2_frac, 6),
                "threshold": min_frac,
                "n_points": len(vals),
            }

        elif method == "trend_mann_kendall_test":
            alpha = float(params.get("alpha", 0.05))
            tau, p_val = stats.kendalltau(xs, vals)
            outcome = "validated" if float(p_val) < alpha else "refuted"
            metrics = {
                "kendall_tau": round(float(tau), 6),
                "p_value": round(float(p_val), 8),
                "alpha": alpha,
                "direction": "increasing" if tau > 0 else "decreasing",
            }

        elif method == "normality_shapiro_test":
            alpha = float(params.get("alpha", 0.05))
            sample = vals[:5000]
            if float(np.std(sample)) <= 1e-12:
                return _failed_result("Constant series has zero variance; Shapiro-Wilk undefined.", repro)
            w_stat, p_val = stats.shapiro(sample)
            # Null hypothesis of Shapiro-Wilk is normality: p >= alpha supports normality
            outcome = "validated" if float(p_val) >= alpha else "refuted"
            metrics = {
                "shapiro_w": round(float(w_stat), 6),
                "p_value": round(float(p_val), 8),
                "alpha": alpha,
                "sample_size": len(sample),
            }

        elif method == "determinism_surrogate_test":
            n_surr = max(10, min(200, int(params.get("n_surrogates", 50))))
            alpha = float(params.get("alpha", 0.05))
            obs_pe = compute_permutation_entropy(vals, order=3, delay=1)
            rng = np.random.default_rng(seed)
            surr_pes = []
            for _ in range(n_surr):
                shuffled = rng.permutation(vals)
                surr_pes.append(compute_permutation_entropy(shuffled, order=3, delay=1))
            surr_arr = np.array(surr_pes, dtype=float)
            surr_mean = float(np.mean(surr_arr))
            surr_std = float(np.std(surr_arr, ddof=1)) if n_surr > 1 else 1e-6
            z_score = (obs_pe - surr_mean) / max(surr_std, 1e-6)
            empirical_p = float((np.sum(surr_arr <= obs_pe) + 1) / (n_surr + 1))
            outcome = "validated" if empirical_p <= alpha and obs_pe < surr_mean else "refuted"
            metrics = {
                "observed_permutation_entropy": obs_pe,
                "surrogate_mean_pe": round(surr_mean, 6),
                "surrogate_std_pe": round(surr_std, 6),
                "z_score": round(float(z_score), 4),
                "empirical_p_value": round(empirical_p, 6),
                "n_surrogates": n_surr,
            }

        elif method == "linear_fit_residual_test":
            min_r2 = float(params.get("min_r2", 0.50))
            slope, intercept, r_val, p_val, std_err = stats.linregress(xs, vals)
            r2 = float(r_val**2)
            outcome = "validated" if r2 >= min_r2 else "refuted"
            metrics = {
                "slope": round(float(slope), 6),
                "intercept": round(float(intercept), 6),
                "r_squared": round(r2, 6),
                "p_value": round(float(p_val), 8),
                "std_err": round(float(std_err), 6),
                "min_r2_threshold": min_r2,
            }
        else:
            return _failed_result(f"Unknown experiment method: {method}", repro)

        comparison = {}
        if comparison_payload and "values" in comparison_payload:
            _, comp_vals = extract_1d_series(comparison_payload)
            m = min(len(vals), len(comp_vals))
            if m >= 3:
                corr, c_p = stats.pearsonr(vals[:m], comp_vals[:m])
                comparison = {
                    "compared_n": m,
                    "pearson_r": round(float(corr), 6),
                    "pearson_p": round(float(c_p), 8),
                    "mean_diff": round(float(np.mean(comp_vals) - np.mean(vals)), 6),
                }

        return {
            "status": "completed",
            "outcome": outcome,
            "metrics": metrics,
            "comparison": comparison,
            "reproducibility": repro,
        }
    except Exception as exc:
        return _failed_result(str(exc), repro)


def _run_graph_small_world(
    payload: dict[str, Any], params: dict[str, Any], seed: int, repro: dict[str, Any]
) -> dict[str, Any]:
    g = nx.Graph()
    for n in payload.get("nodes", []):
        g.add_node(str(n["id"]) if isinstance(n, dict) else str(n))
    for e in payload.get("edges", []):
        g.add_edge(str(e["source"]), str(e["target"]))

    n_nodes = g.number_of_nodes()
    n_edges = g.number_of_edges()
    if n_nodes < 4 or n_edges < 2:
        return _failed_result("Graph too small for random-baseline comparison.", repro)

    obs_c = nx.average_clustering(g)
    n_rand = max(5, min(40, int(params.get("n_random_graphs", 15))))
    min_ratio = float(params.get("min_clustering_ratio", 1.5))

    rand_cs = []
    for i in range(n_rand):
        rg = nx.gnm_random_graph(n_nodes, n_edges, seed=seed + i)
        rand_cs.append(nx.average_clustering(rg))

    mean_rand_c = float(np.mean(rand_cs))
    ratio = obs_c / max(mean_rand_c, 1e-6)
    outcome = "validated" if ratio >= min_ratio else "refuted"
    return {
        "status": "completed",
        "outcome": outcome,
        "metrics": {
            "observed_clustering": round(float(obs_c), 6),
            "er_baseline_clustering": round(mean_rand_c, 6),
            "clustering_ratio": round(float(ratio), 4),
            "threshold_ratio": min_ratio,
        },
        "comparison": {},
        "reproducibility": repro,
    }


def _failed_result(reason: str, repro: dict[str, Any]) -> dict[str, Any]:
    return {
        "status": "failed",
        "outcome": "failed",
        "metrics": {"failure_reason": reason},
        "comparison": {},
        "reproducibility": repro,
    }


def _extract_primary_effect(method: str, metrics: dict[str, Any]) -> float | None:
    if method == "periodicity_fft_test":
        return metrics.get("max_peak_power_fraction")
    if method == "trend_mann_kendall_test":
        return metrics.get("kendall_tau")
    if method == "normality_shapiro_test":
        return metrics.get("shapiro_w")
    if method == "determinism_surrogate_test":
        return metrics.get("z_score")
    if method == "linear_fit_residual_test":
        return metrics.get("r_squared")
    if method == "graph_small_world_test":
        return metrics.get("clustering_ratio")
    return None


def run_experiment_trials(
    method: str,
    payload: dict[str, Any],
    data_type: str,
    parameters: dict[str, Any] | None = None,
    seed: int = 42,
    n_trials: int = 1,
    comparison_payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Run 1..25 seeded trials, returning primary metrics, honest effect size, and 95% CI when multi-trial."""
    base = run_experiment_method(
        method=method,
        payload=payload,
        data_type=data_type,
        parameters=parameters,
        seed=seed,
        comparison_payload=comparison_payload,
    )
    if base["status"] == "failed":
        return {**base, "effect_size": None, "confidence_interval": {}, "n_trials": n_trials}

    eff0 = _extract_primary_effect(method, base["metrics"])
    if n_trials <= 1:
        return {
            **base,
            "effect_size": eff0,
            "confidence_interval": {"note": "Single deterministic/seeded trial; run n_trials > 1 for empirical CI."}
            if eff0 is not None
            else {},
            "n_trials": 1,
        }

    effects = [eff0] if eff0 is not None else []
    validated_count = 1 if base["outcome"] == "validated" else 0
    for i in range(1, n_trials):
        tr = run_experiment_method(
            method=method,
            payload=payload,
            data_type=data_type,
            parameters=parameters,
            seed=seed + i * 17,
            comparison_payload=comparison_payload,
        )
        if tr["outcome"] == "validated":
            validated_count += 1
        e_i = _extract_primary_effect(method, tr["metrics"])
        if e_i is not None:
            effects.append(e_i)

    ci: dict[str, Any] = {}
    mean_eff = eff0
    if len(effects) >= 2:
        arr = np.array(effects, dtype=float)
        mean_eff = round(float(np.mean(arr)), 6)
        std_eff = float(np.std(arr, ddof=1))
        margin = 1.96 * std_eff / np.sqrt(len(arr))
        ci = {
            "mean": mean_eff,
            "std": round(std_eff, 6),
            "ci_95_low": round(mean_eff - margin, 6),
            "ci_95_high": round(mean_eff + margin, 6),
            "validated_trials": validated_count,
            "total_trials": n_trials,
        }

    return {
        **base,
        "effect_size": mean_eff,
        "confidence_interval": ci,
        "n_trials": n_trials,
    }
