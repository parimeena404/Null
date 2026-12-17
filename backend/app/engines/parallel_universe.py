"""Parallel Universes branching transformation engine.

Creates deterministic, lineage-preserving counterfactual versions of observations
without ever modifying the original raw observation.
"""

from __future__ import annotations

import copy
import math
import sys
from typing import Any

import networkx as nx
import numpy as np

from app.engines.math_structure import analyze_graph_structure, analyze_1d_structure


def get_software_versions() -> dict[str, str]:
    return {
        "python": sys.version.split()[0],
        "numpy": np.__version__,
        "networkx": nx.__version__,
    }


AVAILABLE_OPERATIONS = [
    {"id": "normalize_zscore", "label": "Z-Score Normalization", "targets": ["sequence", "time_series"], "params": []},
    {"id": "normalize_minmax", "label": "Min-Max [0, 1] Scaling", "targets": ["sequence", "time_series"], "params": []},
    {"id": "reverse", "label": "Time / Sequence Reversal", "targets": ["sequence", "time_series"], "params": []},
    {"id": "scale", "label": "Scalar Multiplication", "targets": ["sequence", "time_series"], "params": ["factor"]},
    {"id": "affine_transform", "label": "Affine Transform (scale * x + shift)", "targets": ["sequence", "time_series"], "params": ["scale", "shift"]},
    {"id": "permute", "label": "Seeded Random Permutation (Surrogate)", "targets": ["sequence", "time_series"], "params": ["seed"]},
    {"id": "add_noise", "label": "Controlled Gaussian Noise", "targets": ["sequence", "time_series"], "params": ["sigma", "seed"]},
    {"id": "downsample", "label": "Uniform Downsampling", "targets": ["sequence", "time_series"], "params": ["step"]},
    {"id": "change_temporal_resolution", "label": "Bin-Averaged Temporal Resolution Change", "targets": ["sequence", "time_series"], "params": ["bin_size"]},
    {"id": "remove_outliers", "label": "Trim Extreme Observations (|z| > k)", "targets": ["sequence", "time_series"], "params": ["z_threshold"]},
    {"id": "first_difference", "label": "Discrete First Difference (dx)", "targets": ["sequence", "time_series"], "params": []},
    {"id": "moving_average", "label": "Causal Moving Average Smoothing", "targets": ["sequence", "time_series"], "params": ["window"]},
    {"id": "reorder_graph_nodes", "label": "Isomorphic Node Relabeling / Reordering", "targets": ["graph"], "params": ["seed"]},
    {"id": "graph_rewire", "label": "Degree-Preserving Edge Rewiring", "targets": ["graph"], "params": ["swaps", "seed"]},
    {"id": "graph_remove_hub", "label": "Targeted Top-Hub Removal", "targets": ["graph"], "params": ["k"]},
    {"id": "graph_remove_edges_random", "label": "Random Edge Perturbation Removal", "targets": ["graph"], "params": ["fraction", "seed"]},
]


def apply_transformation(
    source_payload: dict[str, Any],
    data_type: str,
    operation: str,
    params: dict[str, Any] | None = None,
    seed: int | None = None,
) -> dict[str, Any]:
    """Apply a mathematical transformation to a payload copy and compute structural delta."""
    params = dict(params or {})
    payload = copy.deepcopy(source_payload)

    if data_type == "graph" or ("nodes" in payload and "edges" in payload):
        return _transform_graph(payload, operation, params, seed)

    if "values" not in payload:
        raise ValueError(f"Transformation '{operation}' requires a sequence/time_series payload with 'values'.")

    vals = np.array([float(v) for v in payload["values"]], dtype=float)
    timestamps = (
        np.array([float(t) for t in payload["timestamps"]], dtype=float)
        if "timestamps" in payload and len(payload["timestamps"]) == len(vals)
        else None
    )

    rng = np.random.default_rng(seed if seed is not None else int(params.get("seed", 42)))

    if operation == "normalize_zscore":
        std = float(np.std(vals, ddof=1)) if len(vals) > 1 else 1.0
        new_vals = (vals - np.mean(vals)) / (std if std > 1e-12 else 1.0)
        new_ts = timestamps
    elif operation == "normalize_minmax":
        span = float(np.max(vals) - np.min(vals))
        new_vals = (vals - np.min(vals)) / (span if span > 1e-12 else 1.0)
        new_ts = timestamps
    elif operation == "reverse":
        new_vals = vals[::-1]
        new_ts = timestamps[::-1] if timestamps is not None else None
    elif operation == "scale":
        factor = float(params.get("factor", 2.0))
        new_vals = vals * factor
        new_ts = timestamps
    elif operation == "affine_transform":
        sc = float(params.get("scale", 1.0))
        sh = float(params.get("shift", 10.0))
        new_vals = vals * sc + sh
        new_ts = timestamps
    elif operation == "change_temporal_resolution":
        bin_size = max(2, min(int(params.get("bin_size", 2)), len(vals) // 3))
        trimmed_len = (len(vals) // bin_size) * bin_size
        new_vals = vals[:trimmed_len].reshape(-1, bin_size).mean(axis=1)
        new_ts = timestamps[:trimmed_len].reshape(-1, bin_size).mean(axis=1) if timestamps is not None else None
    elif operation == "permute":
        idx = rng.permutation(len(vals))
        new_vals = vals[idx]
        new_ts = timestamps
    elif operation == "add_noise":
        sigma = float(params.get("sigma", max(float(np.std(vals)) * 0.25, 0.05)))
        new_vals = vals + rng.normal(0.0, sigma, size=len(vals))
        new_ts = timestamps
    elif operation == "downsample":
        step = max(2, int(params.get("step", 2)))
        new_vals = vals[::step]
        new_ts = timestamps[::step] if timestamps is not None else None
    elif operation == "remove_outliers":
        z_thresh = float(params.get("z_threshold", 2.0))
        std = float(np.std(vals, ddof=1)) if len(vals) > 1 else 1.0
        mask = np.abs(vals - np.mean(vals)) <= z_thresh * (std if std > 1e-12 else 1.0)
        if int(np.sum(mask)) < 3:
            raise ValueError("Outlier removal would leave fewer than 3 observations.")
        new_vals = vals[mask]
        new_ts = timestamps[mask] if timestamps is not None else None
    elif operation == "first_difference":
        if len(vals) < 4:
            raise ValueError("First difference requires at least 4 observations.")
        new_vals = np.diff(vals)
        new_ts = timestamps[1:] if timestamps is not None else None
    elif operation == "moving_average":
        window = max(2, min(int(params.get("window", 5)), len(vals) // 2))
        kernel = np.ones(window) / window
        new_vals = np.convolve(vals, kernel, mode="valid")
        new_ts = timestamps[window - 1 :] if timestamps is not None else None
    else:
        raise ValueError(f"Unsupported 1D transformation operation: {operation}")

    out_payload: dict[str, Any] = {"values": [round(float(v), 6) for v in new_vals]}
    if new_ts is not None:
        out_payload["timestamps"] = [round(float(t), 6) for t in new_ts]

    parent_stats = analyze_1d_structure(payload)["summary"]
    child_stats = analyze_1d_structure(out_payload)["summary"]

    delta: dict[str, Any] = {
        "parent_count": len(vals),
        "child_count": len(new_vals),
        "mean_shift": round(child_stats["mean"] - parent_stats["mean"], 6),
        "std_ratio": round(child_stats["std"] / max(parent_stats["std"], 1e-12), 6),
        "perm_entropy_delta": round(
            child_stats["permutation_entropy"] - parent_stats["permutation_entropy"], 6
        ),
        "spectral_entropy_delta": round(
            child_stats["spectral_entropy"] - parent_stats["spectral_entropy"], 6
        ),
    }

    return {
        "payload": out_payload,
        "summary": child_stats,
        "delta": delta,
        "software_version": get_software_versions(),
    }


def _transform_graph(
    payload: dict[str, Any], operation: str, params: dict[str, Any], seed: int | None
) -> dict[str, Any]:
    g = nx.Graph()
    for n in payload.get("nodes", []):
        g.add_node(str(n["id"]) if isinstance(n, dict) else str(n))
    for e in payload.get("edges", []):
        g.add_edge(str(e["source"]), str(e["target"]), weight=float(e.get("weight", 1.0)))

    parent_summary = analyze_graph_structure(payload)["summary"]
    use_seed = seed if seed is not None else int(params.get("seed", 42))
    rng = np.random.default_rng(use_seed)

    if operation == "reorder_graph_nodes":
        orig_nodes = list(g.nodes())
        perm = rng.permutation(len(orig_nodes))
        mapping = {orig_nodes[i]: f"R{int(perm[i])}" for i in range(len(orig_nodes))}
        g = nx.relabel_nodes(g, mapping)
    elif operation == "graph_rewire":
        swaps = int(params.get("swaps", max(1, g.number_of_edges())))
        if g.number_of_nodes() >= 4 and g.number_of_edges() >= 2:
            nx.double_edge_swap(g, nswap=swaps, max_tries=swaps * 10, seed=use_seed)
    elif operation == "graph_remove_hub":
        k = max(1, min(int(params.get("k", 1)), g.number_of_nodes() - 1))
        hubs = sorted(g.degree(), key=lambda x: x[1], reverse=True)[:k]
        for node_id, _ in hubs:
            g.remove_node(node_id)
    elif operation == "graph_remove_edges_random":
        frac = min(0.9, max(0.05, float(params.get("fraction", 0.25))))
        edges = list(g.edges())
        n_remove = max(1, int(len(edges) * frac))
        if edges:
            chosen = rng.choice(len(edges), size=min(n_remove, len(edges)), replace=False)
            for idx in chosen:
                u, v = edges[int(idx)]
                g.remove_edge(u, v)
    else:
        raise ValueError(f"Unsupported graph transformation operation: {operation}")

    out_payload = {
        "nodes": [{"id": str(u), "degree": int(g.degree(u))} for u in g.nodes()],
        "edges": [{"source": str(u), "target": str(v), "weight": 1.0} for u, v in g.edges()],
    }
    child_summary = analyze_graph_structure(out_payload)["summary"]
    delta = {
        "node_delta": child_summary["node_count"] - parent_summary["node_count"],
        "edge_delta": child_summary["edge_count"] - parent_summary["edge_count"],
        "clustering_delta": round(child_summary["avg_clustering"] - parent_summary["avg_clustering"], 6),
        "path_length_delta": round(
            child_summary["avg_shortest_path_lcc"] - parent_summary["avg_shortest_path_lcc"], 6
        ),
    }
    return {
        "payload": out_payload,
        "summary": child_summary,
        "delta": delta,
        "software_version": get_software_versions(),
    }
