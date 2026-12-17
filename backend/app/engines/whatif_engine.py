"""What-If Universe controlled hypothetical simulator.

Explicitly marks all outputs as hypothetical simulations with stated assumptions,
parameters, uncertainty bounds, and methodological limitations.
"""

from __future__ import annotations

from typing import Any

import networkx as nx
import numpy as np

from app.engines.math_structure import analyze_1d_structure, analyze_graph_structure, extract_1d_series


def run_whatif_simulation(
    payload: dict[str, Any],
    data_type: str,
    simulation_type: str,
    parameters: dict[str, Any] | None = None,
    seed: int = 42,
) -> dict[str, Any]:
    """Run a controlled single-variable hypothetical perturbation."""
    params = dict(parameters or {})
    rng = np.random.default_rng(seed)

    if simulation_type == "hub_and_edge_ablation":
        if data_type != "graph" and "nodes" not in payload:
            raise ValueError("hub_and_edge_ablation requires a graph observation.")
        orig_summary = analyze_graph_structure(payload)["summary"]
        g = nx.Graph()
        for n in payload.get("nodes", []):
            g.add_node(str(n["id"]) if isinstance(n, dict) else str(n))
        for e in payload.get("edges", []):
            g.add_edge(str(e["source"]), str(e["target"]))

        remove_hubs = max(0, min(int(params.get("remove_top_hubs", 2)), g.number_of_nodes() - 1))
        hubs = [u for u, _ in sorted(g.degree(), key=lambda x: x[1], reverse=True)[:remove_hubs]]
        g.remove_nodes_from(hubs)

        sim_payload = {
            "nodes": [{"id": str(u), "degree": int(g.degree(u))} for u in g.nodes()],
            "edges": [{"source": str(u), "target": str(v)} for u, v in g.edges()],
        }
        sim_summary = analyze_graph_structure(sim_payload)["summary"]
        return {
            "is_simulation": True,
            "simulation_type": simulation_type,
            "assumptions": [
                "Targeted node failure occurs without compensatory rewiring.",
                "All other nodes and remaining edges stay fixed.",
            ],
            "parameters": {"remove_top_hubs": remove_hubs, "removed_node_ids": hubs, "seed": seed},
            "original_summary": orig_summary,
            "simulated_summary": sim_summary,
            "simulated_payload": sim_payload,
            "uncertainty": {"model": "deterministic_structural_ablation"},
            "limitations": "Hypothetical static ablation; does not simulate cascading dynamic load redistribution.",
        }

    # 1D simulations
    xs, vals = extract_1d_series(payload)
    orig_summary = analyze_1d_structure(payload)["summary"]
    std = float(np.std(vals, ddof=1)) if len(vals) > 1 else 1.0

    if simulation_type == "noise_sweep":
        noise_mult = float(params.get("noise_std_multiplier", 0.5))
        sigma = max(std * noise_mult, 1e-4)
        sim_vals = vals + rng.normal(0.0, sigma, size=len(vals))
        sim_xs = xs
        assumptions = [f"Additive zero-mean Gaussian measurement noise (sigma={sigma:.4f}).", "Underlying signal remains unchanged."]
    elif simulation_type == "sampling_interval_double":
        sim_vals = vals[::2]
        sim_xs = xs[::2]
        assumptions = ["Sampling cadence halved (interval doubled) without anti-aliasing low-pass filter."]
    elif simulation_type == "clamp_variable_constant":
        q = float(params.get("clamp_value", float(np.median(vals))))
        start_frac = float(params.get("from_fraction", 0.5))
        cut = max(1, min(len(vals) - 1, int(len(vals) * start_frac)))
        sim_vals = vals.copy()
        sim_vals[cut:] = q
        sim_xs = xs
        assumptions = [f"Variable clamped at {q:.4f} after index {cut} while earlier regime stays fixed."]
    elif simulation_type == "single_condition_perturbation":
        gain = float(params.get("gain", 1.25))
        offset = float(params.get("offset", 0.0))
        sim_vals = vals * gain + offset
        sim_xs = xs
        assumptions = [f"Linear response gain={gain}, offset={offset} applied while temporal ordering stays fixed."]
    else:
        raise ValueError(f"Unsupported simulation_type: {simulation_type}")

    sim_payload = {
        "timestamps": [round(float(t), 6) for t in sim_xs],
        "values": [round(float(v), 6) for v in sim_vals],
    }
    sim_summary = analyze_1d_structure(sim_payload)["summary"]
    return {
        "is_simulation": True,
        "simulation_type": simulation_type,
        "assumptions": assumptions,
        "parameters": {**params, "seed": seed},
        "original_summary": orig_summary,
        "simulated_summary": sim_summary,
        "simulated_payload": sim_payload,
        "uncertainty": {"baseline_std": round(std, 6), "simulated_std": sim_summary["std"]},
        "limitations": "Hypothetical numerical simulation under ceteris paribus assumptions; not an empirical observation.",
    }
