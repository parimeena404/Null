"""Deterministic synthetic mathematical dataset generators.

Every generated dataset is explicitly tagged with origin_class='synthetic',
exact mathematical equation, parameter values, and random seed (when stochastic).
Synthetic benchmarks are never presented as real-world empirical measurements.
"""

from __future__ import annotations

import math
from typing import Any

import networkx as nx
import numpy as np


def generate_periodic_coupled_oscillator(
    n: int = 240, dt: float = 0.05, f1: float = 1.2, f2: float = 2.75
) -> dict[str, Any]:
    """Two-frequency coupled harmonic oscillator: x(t) = sin(2pi f1 t) + 0.45 cos(2pi f2 t)."""
    t = np.arange(n, dtype=float) * dt
    values = np.sin(2.0 * np.pi * f1 * t) + 0.45 * np.cos(2.0 * np.pi * f2 * t)
    return {
        "title": "Coupled Harmonic Oscillator (Synthetic)",
        "data_type": "time_series",
        "origin_class": "synthetic",
        "units": "dimensionless amplitude",
        "mechanism": "x(t) = sin(2*pi*f1*t) + 0.45*cos(2*pi*f2*t)",
        "parameters": {"n": n, "dt": dt, "f1": f1, "f2": f2},
        "seed": None,
        "payload": {
            "timestamps": [round(float(v), 6) for v in t],
            "values": [round(float(v), 6) for v in values],
        },
    }


def generate_chaotic_logistic_map(n: int = 220, r: float = 3.92, x0: float = 0.37) -> dict[str, Any]:
    """Chaotic logistic map x_{n+1} = r * x_n * (1 - x_n) for r=3.92."""
    xs = [float(x0)]
    x = float(x0)
    for _ in range(n - 1):
        x = r * x * (1.0 - x)
        xs.append(round(x, 8))
    return {
        "title": "Logistic Map Chaotic Orbit r=3.92 (Synthetic)",
        "data_type": "sequence",
        "origin_class": "synthetic",
        "units": "unit interval [0,1]",
        "mechanism": "x_{n+1} = r * x_n * (1 - x_n)",
        "parameters": {"n": n, "r": r, "x0": x0},
        "seed": None,
        "payload": {"values": xs},
    }


def generate_lorenz_attractor(n: int = 400, dt: float = 0.02) -> dict[str, Any]:
    """RK4 numerical integration of Lorenz system (sigma=10, rho=28, beta=8/3)."""
    sigma, rho, beta = 10.0, 28.0, 8.0 / 3.0
    state = np.array([1.0, 1.0, 1.0], dtype=float)

    def deriv(s: np.ndarray) -> np.ndarray:
        return np.array([
            sigma * (s[1] - s[0]),
            s[0] * (rho - s[2]) - s[1],
            s[0] * s[1] - beta * s[2],
        ])

    rows: list[list[float]] = []
    for _ in range(n):
        rows.append([round(float(state[0]), 6), round(float(state[1]), 6), round(float(state[2]), 6)])
        k1 = deriv(state)
        k2 = deriv(state + 0.5 * dt * k1)
        k3 = deriv(state + 0.5 * dt * k2)
        k4 = deriv(state + dt * k3)
        state = state + (dt / 6.0) * (k1 + 2 * k2 + 2 * k3 + k4)

    return {
        "title": "Lorenz Attractor Trajectory (Synthetic RK4)",
        "data_type": "matrix",
        "origin_class": "synthetic",
        "units": "phase-space coordinates (x, y, z)",
        "mechanism": "dx/dt=10(y-x), dy/dt=x(28-z)-y, dz/dt=xy-(8/3)z",
        "parameters": {"n": n, "dt": dt, "sigma": sigma, "rho": rho, "beta": round(beta, 4)},
        "seed": None,
        "payload": {"columns": ["x", "y", "z"], "matrix": rows},
    }


def generate_random_walk_brownian(n: int = 240, seed: int = 42) -> dict[str, Any]:
    """Seeded discrete Brownian random walk cumulative sum of N(0, 1) steps."""
    rng = np.random.default_rng(seed)
    steps = rng.normal(0.0, 1.0, size=n)
    walk = np.cumsum(steps)
    return {
        "title": "Stochastic Brownian Walk (Synthetic, Seed 42)",
        "data_type": "time_series",
        "origin_class": "synthetic",
        "units": "cumulative displacement",
        "mechanism": "W_k = sum_{i=1..k} eps_i, eps_i ~ Normal(0, 1)",
        "parameters": {"n": n},
        "seed": seed,
        "payload": {
            "timestamps": list(range(n)),
            "values": [round(float(v), 6) for v in walk],
        },
    }


def generate_noisy_chirp_signal(n: int = 256, snr_db: float = 4.0, seed: int = 108) -> dict[str, Any]:
    """Linear frequency sweep embedded in calibrated Gaussian noise."""
    rng = np.random.default_rng(seed)
    t = np.linspace(0.0, 4.0, n)
    clean = np.sin(2.0 * np.pi * (0.6 + 1.1 * t) * t)
    sig_power = float(np.mean(clean**2))
    noise_power = sig_power / (10.0 ** (snr_db / 10.0))
    noise = rng.normal(0.0, math.sqrt(noise_power), size=n)
    observed = clean + noise
    return {
        "title": "Linear Chirp in Calibrated Noise (Synthetic, SNR=4dB)",
        "data_type": "time_series",
        "origin_class": "synthetic",
        "units": "signal amplitude",
        "mechanism": "y(t) = sin(2*pi*(0.6+1.1t)*t) + N(0, sigma^2)",
        "parameters": {"n": n, "snr_db": snr_db},
        "seed": seed,
        "payload": {
            "timestamps": [round(float(v), 6) for v in t],
            "values": [round(float(v), 6) for v in observed],
        },
    }


def generate_repeating_fibonacci_mod(n: int = 160, mod: int = 29) -> dict[str, Any]:
    """Pisano-periodic modular Fibonacci sequence F_k mod 29."""
    seq = [0, 1]
    for _ in range(n - 2):
        seq.append((seq[-1] + seq[-2]) % mod)
    return {
        "title": f"Pisano Modular Sequence F_n mod {mod} (Synthetic)",
        "data_type": "sequence",
        "origin_class": "synthetic",
        "units": f"Z/{mod}Z residue",
        "mechanism": f"F_n = (F_{{n-1}} + F_{{n-2}}) mod {mod}",
        "parameters": {"n": n, "mod": mod},
        "seed": None,
        "payload": {"values": seq[:n]},
    }


def generate_scale_free_network(n_nodes: int = 36, m: int = 2, seed: int = 77) -> dict[str, Any]:
    """Barabasi-Albert preferential attachment network."""
    g = nx.barabasi_albert_graph(n_nodes, m, seed=seed)
    nodes = [{"id": str(u), "label": f"N{u}", "degree": int(g.degree(u))} for u in g.nodes()]
    edges = [{"source": str(u), "target": str(v), "weight": 1.0} for u, v in g.edges()]
    return {
        "title": "Barabasi-Albert Scale-Free Network (Synthetic)",
        "data_type": "graph",
        "origin_class": "synthetic",
        "units": "unweighted topology",
        "mechanism": "Barabasi-Albert preferential attachment (n=36, m=2)",
        "parameters": {"n_nodes": n_nodes, "m": m},
        "seed": seed,
        "payload": {"nodes": nodes, "edges": edges},
    }


def generate_prime_gap_sequence(limit_primes: int = 120) -> dict[str, Any]:
    """Exact sequence of consecutive prime gaps g_n = p_{n+1} - p_n."""
    primes: list[int] = []
    candidate = 2
    while len(primes) <= limit_primes:
        is_prime = all(candidate % p != 0 for p in primes if p * p <= candidate)
        if is_prime:
            primes.append(candidate)
        candidate += 1
    gaps = [primes[i + 1] - primes[i] for i in range(limit_primes)]
    return {
        "title": "Prime Number Gap Sequence (Deterministic Math)",
        "data_type": "sequence",
        "origin_class": "synthetic",
        "units": "integer difference",
        "mechanism": "g_n = p_{n+1} - p_n for first 120 prime intervals",
        "parameters": {"count": limit_primes},
        "seed": None,
        "payload": {"values": gaps},
    }


SYNTHETIC_CATALOG: dict[str, callable] = {
    "periodic_oscillator": generate_periodic_coupled_oscillator,
    "chaotic_logistic": generate_chaotic_logistic_map,
    "lorenz_attractor": generate_lorenz_attractor,
    "brownian_walk": generate_random_walk_brownian,
    "noisy_chirp": generate_noisy_chirp_signal,
    "pisano_fibonacci_mod": generate_repeating_fibonacci_mod,
    "scale_free_network": generate_scale_free_network,
    "prime_gaps": generate_prime_gap_sequence,
}
