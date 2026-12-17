"""Invariant Investigation Engine: measures exact property survival under specified transformation groups."""

from __future__ import annotations

from typing import Any

from app.engines.math_structure import inspect_observation_structure
from app.engines.parallel_universe import apply_transformation

TRANSFORMATION_GROUPS = [
    {"id": "scale_group", "label": "Positive Scaling (x -> 3.5x)", "operation": "scale", "params": {"factor": 3.5}, "targets": ["1d"]},
    {"id": "translation_group", "label": "Affine Translation (x -> x + 10.0)", "operation": "affine_transform", "params": {"scale": 1.0, "shift": 10.0}, "targets": ["1d"]},
    {"id": "zscore_group", "label": "Affine Normalization ((x - mu)/sigma)", "operation": "normalize_zscore", "params": {}, "targets": ["1d"]},
    {"id": "reversal_group", "label": "Time / Order Reversal (x_t -> x_{T-t})", "operation": "reverse", "params": {}, "targets": ["1d"]},
    {"id": "permutation_group", "label": "Symmetric Permutation Group S_N", "operation": "permute", "params": {}, "targets": ["1d"]},
    {"id": "noise_perturbation", "label": "Additive Gaussian Noise Perturbation", "operation": "add_noise", "params": {}, "targets": ["1d"]},
    {"id": "graph_node_reordering_group", "label": "Graph Node Relabeling Isomorphism", "operation": "reorder_graph_nodes", "params": {}, "targets": ["graph"]},
    {"id": "graph_degree_preserving_rewire", "label": "Degree-Preserving Double-Edge Swap", "operation": "graph_rewire", "params": {}, "targets": ["graph"]},
]


def evaluate_invariants(
    raw_payload: dict[str, Any],
    data_type: str,
    transformation_group: str,
    tolerance: float = 1e-3,
    transformed_payload: dict[str, Any] | None = None,
    params: dict[str, Any] | None = None,
    seed: int = 42,
) -> dict[str, Any]:
    """Compare mathematical properties before and after a specified transformation group."""
    baseline = inspect_observation_structure(data_type, raw_payload)
    base_summary = baseline.get("summary", {})

    group_def = next((g for g in TRANSFORMATION_GROUPS if g["id"] == transformation_group), None)
    if transformed_payload is None:
        if not group_def:
            raise ValueError(f"Unknown transformation_group: {transformation_group}")
        merged_params = {**group_def["params"], **(params or {})}
        tx_res = apply_transformation(
            source_payload=raw_payload,
            data_type=data_type,
            operation=group_def["operation"],
            params=merged_params,
            seed=seed,
        )
        transformed_payload = tx_res["payload"]

    after = inspect_observation_structure(data_type, transformed_payload)
    after_summary = after.get("summary", {})

    survived: list[dict[str, Any]] = []
    lost: list[dict[str, Any]] = []
    deltas: dict[str, float] = {}

    for prop, val_before in base_summary.items():
        if not isinstance(val_before, (int, float)):
            continue
        val_after = after_summary.get(prop)
        if not isinstance(val_after, (int, float)):
            continue
        diff = abs(float(val_after) - float(val_before))
        rel = diff / max(abs(float(val_before)), 1.0)
        deltas[prop] = round(diff, 8)
        entry = {
            "property": prop,
            "before": val_before,
            "after": val_after,
            "abs_delta": round(diff, 8),
            "rel_delta": round(rel, 8),
        }
        if diff <= tolerance or rel <= tolerance:
            survived.append(entry)
        else:
            lost.append(entry)

    return {
        "transformation_group": transformation_group,
        "group_label": group_def["label"] if group_def else transformation_group,
        "tolerance": tolerance,
        "survived_properties": survived,
        "lost_properties": lost,
        "deltas": deltas,
        "epistemic_statement": (
            f"Invariant classification holds strictly under '{transformation_group}' within tolerance={tolerance}. "
            "Properties invariant under one group may disappear under another."
        ),
    }
