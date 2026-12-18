"""Mathematical structure inspection engine (Structure Room)."""

from __future__ import annotations

import math
from collections import Counter
from typing import Any

import networkx as nx
import numpy as np

from app.engines import _stats as stats


def compute_permutation_entropy(values: np.ndarray, order: int = 3, delay: int = 1) -> float:
    """Normalized permutation entropy in [0, 1] (Bandt & Pompe, 2002)."""
    n = len(values)
    if n < (order - 1) * delay + 2:
        return 0.0
    patterns: list[tuple[int, ...]] = []
    for i in range(n - (order - 1) * delay):
        window = values[i : i + order * delay : delay]
        patterns.append(tuple(np.argsort(window, kind="mergesort")))
    counts = Counter(patterns)
    probs = np.array(list(counts.values()), dtype=float) / len(patterns)
    entropy = -float(np.sum(probs * np.log2(probs + 1e-15)))
    max_entropy = math.log2(math.factorial(order))
    return round(entropy / max_entropy, 6) if max_entropy > 0 else 0.0


def extract_1d_series(payload: dict[str, Any]) -> tuple[np.ndarray, np.ndarray]:
    """Extract (x_axis, values) arrays from sequence, time_series, or matrix first column."""
    if "values" in payload and isinstance(payload["values"], list):
        vals = np.array([float(v) for v in payload["values"]], dtype=float)
        if "timestamps" in payload and len(payload["timestamps"]) == len(vals):
            xs = np.array([float(t) for t in payload["timestamps"]], dtype=float)
        else:
            xs = np.arange(len(vals), dtype=float)
        return xs, vals
    if "matrix" in payload and isinstance(payload["matrix"], list) and payload["matrix"]:
        arr = np.array(payload["matrix"], dtype=float)
        vals = arr[:, 0]
        return np.arange(len(vals), dtype=float), vals
    if "records" in payload and isinstance(payload["records"], list):
        nums = []
        for row in payload["records"]:
            for v in row.values():
                if isinstance(v, (int, float)):
                    nums.append(float(v))
                    break
        vals = np.array(nums, dtype=float)
        return np.arange(len(vals), dtype=float), vals
    raise ValueError("Observation payload does not contain an extractable 1D numeric series.")


def analyze_1d_structure(payload: dict[str, Any]) -> dict[str, Any]:
    """Compute descriptive stats, autocorrelation, FFT spectrum, phase space, and entropy."""
    xs, vals = extract_1d_series(payload)
    n = len(vals)
    if n < 3:
        raise ValueError("At least 3 numeric points are required for structural analysis.")

    mean_v = float(np.mean(vals))
    std_v = float(np.std(vals, ddof=1)) if n > 1 else 0.0
    median_v = float(np.median(vals))
    q25, q75 = np.percentile(vals, [25, 75])

    # Linear trend
    slope, intercept, r_val, p_val, _ = stats.linregress(xs, vals)

    # Autocorrelation lags 1..min(16, n//3)
    max_lag = max(1, min(16, n // 3))
    centered = vals - mean_v
    denom = float(np.dot(centered, centered))
    acf: list[dict[str, float]] = []
    for lag in range(1, max_lag + 1):
        corr = float(np.dot(centered[:-lag], centered[lag:]) / denom) if denom > 1e-15 else 0.0
        acf.append({"lag": lag, "correlation": round(corr, 6)})

    # FFT spectrum (sampling step estimated from median dx)
    diffs = np.diff(xs)
    dt = float(np.median(diffs)) if len(diffs) > 0 and np.median(diffs) > 0 else 1.0
    fft_vals = np.fft.rfft(centered)
    freqs = np.fft.rfftfreq(n, d=dt)
    power = np.abs(fft_vals) ** 2
    if len(power) > 1:
        power_ac = power[1:]
        freqs_ac = freqs[1:]
        total_power = float(np.sum(power_ac)) + 1e-15
        norm_power = power_ac / total_power
        spectral_entropy = round(
            float(-np.sum(norm_power * np.log2(norm_power + 1e-15)) / max(math.log2(len(norm_power)), 1.0)),
            6,
        )
        top_idx = np.argsort(power_ac)[::-1][:5]
        dominant_freqs = [
            {
                "frequency": round(float(freqs_ac[i]), 6),
                "power": round(float(power_ac[i]), 4),
                "power_fraction": round(float(norm_power[i]), 6),
            }
            for i in top_idx
        ]
        spectrum_points = [
            {"frequency": round(float(freqs_ac[i]), 6), "power": round(float(power_ac[i]), 4)}
            for i in range(min(len(freqs_ac), 200))
        ]
    else:
        spectral_entropy = 0.0
        dominant_freqs = []
        spectrum_points = []

    perm_entropy = compute_permutation_entropy(vals, order=3, delay=1)
    phase_space = [
        {"x": round(float(vals[i]), 6), "y": round(float(vals[i + 1]), 6)}
        for i in range(min(n - 1, 500))
    ]

    return {
        "representation": "1d_signal",
        "count": n,
        "summary": {
            "mean": round(mean_v, 6),
            "std": round(std_v, 6),
            "median": round(median_v, 6),
            "min": round(float(np.min(vals)), 6),
            "max": round(float(np.max(vals)), 6),
            "iqr": round(float(q75 - q25), 6),
            "skewness": round(float(stats.skew(vals)), 6) if std_v > 1e-12 else 0.0,
            "kurtosis": round(float(stats.kurtosis(vals)), 6) if std_v > 1e-12 else 0.0,
            "trend_slope": round(float(slope), 6),
            "trend_r2": round(float(r_val**2), 6),
            "trend_p_value": round(float(p_val), 8),
            "permutation_entropy": perm_entropy,
            "spectral_entropy": spectral_entropy,
        },
        "dominant_frequencies": dominant_freqs,
        "autocorrelation": acf,
        "series": [
            {"x": round(float(xs[i]), 6), "y": round(float(vals[i]), 6)}
            for i in range(min(n, 1000))
        ],
        "spectrum": spectrum_points,
        "phase_space": phase_space,
    }


def analyze_matrix_structure(payload: dict[str, Any]) -> dict[str, Any]:
    """Compute matrix SVD, rank, condition number, column stats, and correlation matrix."""
    raw_mat = payload.get("matrix")
    if not raw_mat or not isinstance(raw_mat, list):
        raise ValueError("Payload does not contain a matrix.")
    mat = np.array(raw_mat, dtype=float)
    if mat.ndim != 2:
        raise ValueError("Matrix must be 2-dimensional.")

    rows, cols = mat.shape
    singular_values = np.linalg.svd(mat, compute_uv=False)
    rank = int(np.linalg.matrix_rank(mat))
    frobenius = float(np.linalg.norm(mat, ord="fro"))
    col_names = payload.get("columns") or [f"c{i}" for i in range(cols)]

    col_stats = [
        {
            "column": str(col_names[j]) if j < len(col_names) else f"c{j}",
            "mean": round(float(np.mean(mat[:, j])), 6),
            "std": round(float(np.std(mat[:, j], ddof=1)) if rows > 1 else 0.0, 6),
            "min": round(float(np.min(mat[:, j])), 6),
            "max": round(float(np.max(mat[:, j])), 6),
        }
        for j in range(cols)
    ]

    corr = np.corrcoef(mat, rowvar=False) if cols >= 2 and rows >= 2 else np.array([[1.0]])
    corr = np.nan_to_num(corr, nan=0.0)

    eigenvalues: list[float] = []
    if rows == cols and rows <= 64:
        eigs = np.linalg.eigvals(mat)
        eigenvalues = [round(float(np.real(ev)), 6) for ev in eigs[:12]]

    return {
        "representation": "matrix",
        "shape": [int(rows), int(cols)],
        "summary": {
            "rank": rank,
            "frobenius_norm": round(frobenius, 6),
            "condition_number": round(float(singular_values[0] / max(singular_values[-1], 1e-12)), 4),
            "singular_values": [round(float(s), 6) for s in singular_values[:12]],
            "eigenvalues_real": eigenvalues,
        },
        "column_stats": col_stats,
        "correlation_matrix": [[round(float(v), 4) for v in row] for row in corr],
        "preview_rows": [[round(float(v), 5) for v in row] for row in mat[:100]],
    }


def analyze_graph_structure(payload: dict[str, Any]) -> dict[str, Any]:
    """Compute NetworkX topology, centralities, clustering, path length, and spectrum."""
    nodes = payload.get("nodes", [])
    edges = payload.get("edges", [])
    g = nx.Graph()
    for n in nodes:
        nid = str(n["id"]) if isinstance(n, dict) else str(n)
        g.add_node(nid)
    for e in edges:
        if isinstance(e, dict):
            g.add_edge(str(e["source"]), str(e["target"]), weight=float(e.get("weight", 1.0)))

    n_nodes = g.number_of_nodes()
    n_edges = g.number_of_edges()
    if n_nodes == 0:
        raise ValueError("Graph contains zero nodes.")

    degrees = [d for _, d in g.degree()]
    comps = list(nx.connected_components(g))
    largest_cc = g.subgraph(max(comps, key=len)).copy()
    avg_path = nx.average_shortest_path_length(largest_cc) if largest_cc.number_of_nodes() > 1 else 0.0
    clustering = nx.average_clustering(g)
    transitivity = nx.transitivity(g)
    density = nx.density(g)
    centrality = nx.degree_centrality(g)
    betweenness = nx.betweenness_centrality(g)

    top_nodes = sorted(
        [
            {
                "id": nid,
                "degree": int(g.degree(nid)),
                "degree_centrality": round(float(centrality[nid]), 5),
                "betweenness": round(float(betweenness[nid]), 5),
            }
            for nid in g.nodes()
        ],
        key=lambda x: x["degree"],
        reverse=True,
    )[:12]

    laplacian_eigs = sorted(float(v) for v in np.real(nx.laplacian_spectrum(g)))[:10]
    degree_hist = Counter(degrees)

    return {
        "representation": "graph",
        "summary": {
            "node_count": n_nodes,
            "edge_count": n_edges,
            "density": round(float(density), 6),
            "connected_components": len(comps),
            "avg_degree": round(float(np.mean(degrees)), 4),
            "max_degree": int(max(degrees)) if degrees else 0,
            "avg_clustering": round(float(clustering), 6),
            "transitivity": round(float(transitivity), 6),
            "avg_shortest_path_lcc": round(float(avg_path), 5),
            "algebraic_connectivity": round(float(laplacian_eigs[1]), 6) if len(laplacian_eigs) > 1 else 0.0,
        },
        "top_nodes": top_nodes,
        "degree_distribution": [
            {"degree": int(k), "count": int(v)} for k, v in sorted(degree_hist.items())
        ],
        "nodes": [{"id": str(u), "degree": int(g.degree(u))} for u in g.nodes()],
        "edges": [{"source": str(u), "target": str(v)} for u, v in g.edges()],
    }


def analyze_event_sequence(payload: dict[str, Any]) -> dict[str, Any]:
    """Analyze discrete event sequences and Shannon transition entropy."""
    events = payload.get("events", [])
    if not events:
        raise ValueError("Event sequence is empty.")
    labels = [str(e.get("type", e) if isinstance(e, dict) else e) for e in events]
    counts = Counter(labels)
    total = len(labels)
    probs = np.array([c / total for c in counts.values()], dtype=float)
    shannon = -float(np.sum(probs * np.log2(probs + 1e-15)))
    return {
        "representation": "event_sequence",
        "summary": {
            "event_count": total,
            "unique_types": len(counts),
            "shannon_entropy_bits": round(shannon, 6),
        },
        "type_distribution": [{"type": k, "count": v} for k, v in counts.most_common()],
    }


def inspect_observation_structure(data_type: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Dispatch mathematical structure inspection based on data_type or payload shape."""
    if data_type == "graph" or ("nodes" in payload and "edges" in payload):
        return analyze_graph_structure(payload)
    if data_type == "event_sequence" or "events" in payload:
        return analyze_event_sequence(payload)
    if data_type == "matrix" or ("matrix" in payload and not ("values" in payload)):
        mat_res = analyze_matrix_structure(payload)
        # Also provide 1st-column 1D spectral preview if 2D matrix has >= 6 rows
        if len(payload.get("matrix", [])) >= 6:
            mat_res["first_column_signal"] = analyze_1d_structure(payload)
        return mat_res
    if "values" in payload or "records" in payload:
        return analyze_1d_structure(payload)
    raise ValueError(f"Observation type '{data_type}' has no numeric/structural representation yet.")
