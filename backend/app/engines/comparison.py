"""Structural Comparison Engine with explicit assumption checks, limitations, and transformation sensitivity."""

from __future__ import annotations

import math
from typing import Any

import networkx as nx
import numpy as np

from app.engines import _stats as stats
from app.engines._stats import jensenshannon_distance as jensenshannon
from app.engines.math_structure import analyze_1d_structure, analyze_graph_structure, extract_1d_series

COMPARISON_METHODS = [
    {"id": "pearson_correlation", "label": "Pearson Linear Correlation", "targets": ["1d"]},
    {"id": "spearman_correlation", "label": "Spearman Rank Correlation", "targets": ["1d"]},
    {"id": "cosine_similarity", "label": "Cosine Vector Similarity", "targets": ["1d"]},
    {"id": "euclidean_distance", "label": "Normalized Euclidean Distance", "targets": ["1d"]},
    {"id": "dynamic_time_warping", "label": "Bounded Dynamic Time Warping (DTW)", "targets": ["1d"]},
    {"id": "spectral_js_divergence", "label": "FFT Spectral Jensen-Shannon Divergence", "targets": ["1d"]},
    {"id": "distribution_ks_wasserstein", "label": "Kolmogorov-Smirnov & Wasserstein Distribution Comparison", "targets": ["1d"]},
    {"id": "entropy_comparison", "label": "Permutation & Spectral Entropy Comparison", "targets": ["1d"]},
    {"id": "graph_structural_comparison", "label": "Graph Degree, Clustering & Laplacian Spectrum Comparison", "targets": ["graph"]},
]


def _bounded_dtw(a: np.ndarray, b: np.ndarray, window: int) -> float:
    """Memory-lean Sakoe-Chiba banded DTW distance normalized by path length."""
    n, m = len(a), len(b)
    w = max(window, abs(n - m))
    prev = np.full(m + 1, np.inf, dtype=float)
    curr = np.full(m + 1, np.inf, dtype=float)
    prev[0] = 0.0
    for i in range(1, n + 1):
        curr.fill(np.inf)
        j_start = max(1, i - w)
        j_end = min(m, i + w)
        ai = a[i - 1]
        for j in range(j_start, j_end + 1):
            cost = abs(ai - b[j - 1])
            curr[j] = cost + min(prev[j], curr[j - 1], prev[j - 1])
        prev, curr = curr, prev
    return float(prev[m] / (n + m))


def compare_structures(
    left_payload: dict[str, Any],
    left_type: str,
    right_payload: dict[str, Any],
    right_type: str,
    method: str,
    parameters: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compare two observations or universes while verifying mathematical assumptions."""
    params = dict(parameters or {})
    is_left_graph = left_type == "graph" or ("nodes" in left_payload and "edges" in left_payload)
    is_right_graph = right_type == "graph" or ("nodes" in right_payload and "edges" in right_payload)

    if method == "graph_structural_comparison":
        if not (is_left_graph and is_right_graph):
            raise ValueError("Graph structural comparison requires both inputs to be graphs.")
        ga = analyze_graph_structure(left_payload)
        gb = analyze_graph_structure(right_payload)
        deg_a = np.array([n["degree"] for n in ga["nodes"]], dtype=float)
        deg_b = np.array([n["degree"] for n in gb["nodes"]], dtype=float)
        ks_stat, ks_p = stats.ks_2samp(deg_a, deg_b)
        wass = float(stats.wasserstein_distance(deg_a, deg_b))

        g1 = nx.Graph()
        g1.add_edges_from((str(e["source"]), str(e["target"])) for e in left_payload.get("edges", []))
        g2 = nx.Graph()
        g2.add_edges_from((str(e["source"]), str(e["target"])) for e in right_payload.get("edges", []))
        l1 = np.sort(np.real(nx.laplacian_spectrum(g1)))[:16] if g1.number_of_nodes() > 0 else np.zeros(1)
        l2 = np.sort(np.real(nx.laplacian_spectrum(g2)))[:16] if g2.number_of_nodes() > 0 else np.zeros(1)
        k = min(len(l1), len(l2))
        lap_dist = float(np.linalg.norm(l1[:k] - l2[:k]) / max(k, 1))

        return {
            "method": method,
            "parameters": params,
            "result": {
                "degree_ks_stat": round(float(ks_stat), 6),
                "degree_ks_p_value": round(float(ks_p), 8),
                "degree_wasserstein_distance": round(wass, 6),
                "laplacian_prefix_l2": round(lap_dist, 6),
                "clustering_delta": round(ga["summary"]["avg_clustering"] - gb["summary"]["avg_clustering"], 6),
                "density_delta": round(ga["summary"]["density"] - gb["summary"]["density"], 6),
            },
            "interpretation": (
                "Low degree Wasserstein distance and similar clustering indicate comparable degree topology; "
                "this does not imply node-level isomorphism or shared generative origin."
            ),
            "limitations": "Node counts or edge densities may differ; Laplacian prefix truncates spectra to min(N1, N2, 16).",
            "sensitivity": {"node_reordering": "invariant", "edge_rewiring": "sensitive to clustering, invariant to degree distribution"},
        }

    if is_left_graph or is_right_graph:
        raise ValueError(f"Method '{method}' operates on 1D numeric series; use 'graph_structural_comparison' for graphs.")

    _, a = extract_1d_series(left_payload)
    _, b = extract_1d_series(right_payload)
    if len(a) < 4 or len(b) < 4:
        raise ValueError("Both inputs must contain at least 4 numeric observations.")

    min_len = min(len(a), len(b))

    if method == "pearson_correlation":
        a_cut, b_cut = a[:min_len], b[:min_len]
        if float(np.std(a_cut)) <= 1e-12 or float(np.std(b_cut)) <= 1e-12:
            raise ValueError("Pearson correlation requires nonzero variance in both series.")
        r, p = stats.pearsonr(a_cut, b_cut)
        # Fisher z 95% confidence interval when n > 4 and |r| < 0.9999
        ci = [None, None]
        if min_len > 4 and abs(float(r)) < 0.9999:
            z = math.atanh(float(r))
            se = 1.0 / math.sqrt(min_len - 3)
            ci = [round(math.tanh(z - 1.96 * se), 6), round(math.tanh(z + 1.96 * se), 6)]
        return {
            "method": method,
            "parameters": {"aligned_length": min_len, **params},
            "result": {"pearson_r": round(float(r), 6), "p_value": round(float(p), 8), "ci_95": ci},
            "interpretation": "Measures linear index-aligned co-variation only; high |r| never proves shared mechanism.",
            "limitations": "Assumes aligned indices, linearity, and sensitivity to outliers or phase shifts.",
            "sensitivity": {"scale_and_shift": "invariant", "permutation": "destroyed", "phase_shift": "highly sensitive"},
        }

    if method == "spearman_correlation":
        a_cut, b_cut = a[:min_len], b[:min_len]
        rho, p = stats.spearmanr(a_cut, b_cut)
        return {
            "method": method,
            "parameters": {"aligned_length": min_len, **params},
            "result": {"spearman_rho": round(float(rho), 6), "p_value": round(float(p), 8)},
            "interpretation": "Measures monotonic rank co-variation; robust to monotone rescaling.",
            "limitations": "Requires index-aligned observations; blind to non-monotonic or phase-lagged relationships.",
            "sensitivity": {"monotone_transform": "invariant", "permutation": "destroyed"},
        }

    if method == "cosine_similarity":
        a_cut, b_cut = a[:min_len], b[:min_len]
        denom = float(np.linalg.norm(a_cut) * np.linalg.norm(b_cut))
        cos = float(np.dot(a_cut, b_cut) / denom) if denom > 1e-12 else 0.0
        return {
            "method": method,
            "parameters": {"aligned_length": min_len, **params},
            "result": {"cosine_similarity": round(cos, 6)},
            "interpretation": "Measures angular alignment in R^N; non-zero mean offsets dominate uncentered cosine.",
            "limitations": "Not shift-invariant unless series are mean-centered first.",
            "sensitivity": {"positive_scaling": "invariant", "translation": "sensitive"},
        }

    if method == "euclidean_distance":
        z_a = (a[:min_len] - np.mean(a[:min_len])) / max(float(np.std(a[:min_len])), 1e-12)
        z_b = (b[:min_len] - np.mean(b[:min_len])) / max(float(np.std(b[:min_len])), 1e-12)
        raw_dist = float(np.linalg.norm(a[:min_len] - b[:min_len]) / math.sqrt(min_len))
        z_dist = float(np.linalg.norm(z_a - z_b) / math.sqrt(min_len))
        return {
            "method": method,
            "parameters": {"aligned_length": min_len, **params},
            "result": {"rmse_raw": round(raw_dist, 6), "rmse_zscore": round(z_dist, 6)},
            "interpretation": "Root-mean-square pointwise separation in raw and z-normalized space.",
            "limitations": "Raw RMSE is meaningless if units differ; both assume index alignment.",
            "sensitivity": {"scale_and_shift": "raw sensitive; z-normalized invariant"},
        }

    if method == "dynamic_time_warping":
        cap = min(600, int(params.get("max_len", 400)))
        a_c = a[:cap]
        b_c = b[:cap]
        a_z = (a_c - np.mean(a_c)) / max(float(np.std(a_c)), 1e-12)
        b_z = (b_c - np.mean(b_c)) / max(float(np.std(b_c)), 1e-12)
        win = int(params.get("window", max(12, min(len(a_z), len(b_z)) // 5)))
        dtw_dist = _bounded_dtw(a_z, b_z, win)
        return {
            "method": method,
            "parameters": {"window": win, "lengths": [len(a_z), len(b_z)], "z_normalized": True},
            "result": {"normalized_dtw_distance": round(dtw_dist, 6)},
            "interpretation": "Non-linear elastic alignment distance across phase shifts or tempo warps.",
            "limitations": f"Capped at {cap} points and banded window={win} for O(N·w) low-RAM execution.",
            "sensitivity": {"phase_warping": "tolerant", "permutation": "sensitive"},
        }

    if method == "spectral_js_divergence":
        n_bins = min(128, min_len // 2)
        pa = np.abs(np.fft.rfft(a - np.mean(a)))[1 : n_bins + 1] ** 2
        pb = np.abs(np.fft.rfft(b - np.mean(b)))[1 : n_bins + 1] ** 2
        pa = pa / max(float(np.sum(pa)), 1e-15)
        pb = pb / max(float(np.sum(pb)), 1e-15)
        m_len = min(len(pa), len(pb))
        js = float(jensenshannon(pa[:m_len] + 1e-12, pb[:m_len] + 1e-12) ** 2)
        return {
            "method": method,
            "parameters": {"n_freq_bins": m_len},
            "result": {"spectral_js_divergence": round(js, 6), "spectral_similarity": round(1.0 - js, 6)},
            "interpretation": "Compares normalized frequency-domain energy profiles regardless of phase.",
            "limitations": "Assumes comparable sampling rates; ignores time localization and amplitude scale.",
            "sensitivity": {"time_reversal": "invariant", "shift_scale": "invariant", "permutation": "flattened"},
        }

    if method == "distribution_ks_wasserstein":
        ks_stat, ks_p = stats.ks_2samp(a, b)
        wass_raw = float(stats.wasserstein_distance(a, b))
        a_z = (a - np.mean(a)) / max(float(np.std(a)), 1e-12)
        b_z = (b - np.mean(b)) / max(float(np.std(b)), 1e-12)
        wass_z = float(stats.wasserstein_distance(a_z, b_z))
        return {
            "method": method,
            "parameters": {"lengths": [len(a), len(b)]},
            "result": {
                "ks_statistic": round(float(ks_stat), 6),
                "ks_p_value": round(float(ks_p), 8),
                "wasserstein_raw": round(wass_raw, 6),
                "wasserstein_zscore": round(wass_z, 6),
            },
            "interpretation": "Tests whether marginal empirical distributions match independent of ordering.",
            "limitations": "Completely blind to temporal ordering (a periodic wave and its shuffled permutation look identical).",
            "sensitivity": {"permutation": "strictly invariant"},
        }

    if method == "entropy_comparison":
        sa = analyze_1d_structure(left_payload)["summary"]
        sb = analyze_1d_structure(right_payload)["summary"]
        pe_diff = abs(sa["permutation_entropy"] - sb["permutation_entropy"])
        se_diff = abs(sa["spectral_entropy"] - sb["spectral_entropy"])
        return {
            "method": method,
            "parameters": {"order": 3},
            "result": {
                "left_permutation_entropy": sa["permutation_entropy"],
                "right_permutation_entropy": sb["permutation_entropy"],
                "permutation_entropy_delta": round(pe_diff, 6),
                "left_spectral_entropy": sa["spectral_entropy"],
                "right_spectral_entropy": sb["spectral_entropy"],
                "spectral_entropy_delta": round(se_diff, 6),
            },
            "interpretation": "Compares ordinal dynamical complexity and spectral flatness without requiring equal lengths.",
            "limitations": "Equal entropy values can arise from completely distinct dynamical mechanisms.",
            "sensitivity": {"monotone_scaling": "permutation entropy invariant", "permutation": "increases PE toward 1"},
        }

    raise ValueError(f"Unknown structural comparison method: {method}")
