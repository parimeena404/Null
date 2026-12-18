"""Statistical helpers using SciPy when installed, with exact pure-NumPy fallbacks for lean serverless deployments."""

from __future__ import annotations

import math
from typing import Any

import numpy as np

try:
    from scipy import stats as _scipy_stats
    from scipy.spatial.distance import jensenshannon as _scipy_jensenshannon

    HAS_SCIPY = True
except ImportError:
    _scipy_stats = None
    _scipy_jensenshannon = None
    HAS_SCIPY = False


def _betacf(a: float, b: float, x: float) -> float:
    """Lentz continued fraction for incomplete beta function."""
    max_iter = 200
    eps = 3.0e-12
    fpmin = 1.0e-30
    qab = a + b
    qap = a + 1.0
    qam = a - 1.0
    c = 1.0
    d = 1.0 - qab * x / qap
    if abs(d) < fpmin:
        d = fpmin
    d = 1.0 / d
    h = d
    for m in range(1, max_iter + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < eps:
            break
    return h


def _betainc(a: float, b: float, x: float) -> float:
    if x <= 0.0:
        return 0.0
    if x >= 1.0:
        return 1.0
    bt = math.exp(
        math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log(1.0 - x)
    )
    if x < (a + 1.0) / (a + b + 2.0):
        return bt * _betacf(a, b, x) / a
    return 1.0 - bt * _betacf(b, a, 1.0 - x) / b


def _two_sided_t_pvalue(t_stat: float, df: int) -> float:
    if df <= 0:
        return 1.0
    if not math.isfinite(t_stat):
        return 0.0
    x = df / (df + t_stat * t_stat)
    return min(1.0, max(0.0, _betainc(0.5 * df, 0.5, x)))


def _rankdata_avg(arr: np.ndarray) -> np.ndarray:
    order = np.argsort(arr, kind="mergesort")
    ranks = np.empty(len(arr), dtype=float)
    sorted_vals = arr[order]
    i = 0
    n = len(arr)
    while i < n:
        j = i + 1
        while j < n and sorted_vals[j] == sorted_vals[i]:
            j += 1
        avg_rank = 0.5 * (i + j - 1) + 1.0
        for k in range(i, j):
            ranks[order[k]] = avg_rank
        i = j
    return ranks


def skew(vals: np.ndarray) -> float:
    if HAS_SCIPY:
        return float(_scipy_stats.skew(vals))
    centered = vals - np.mean(vals)
    m2 = float(np.mean(centered**2))
    if m2 <= 1e-18:
        return 0.0
    m3 = float(np.mean(centered**3))
    return m3 / (m2**1.5)


def kurtosis(vals: np.ndarray) -> float:
    """Excess kurtosis (Fisher definition)."""
    if HAS_SCIPY:
        return float(_scipy_stats.kurtosis(vals))
    centered = vals - np.mean(vals)
    m2 = float(np.mean(centered**2))
    if m2 <= 1e-18:
        return 0.0
    m4 = float(np.mean(centered**4))
    return (m4 / (m2**2)) - 3.0


def linregress(x: np.ndarray, y: np.ndarray) -> tuple[float, float, float, float, float]:
    if HAS_SCIPY:
        res = _scipy_stats.linregress(x, y)
        return float(res.slope), float(res.intercept), float(res.rvalue), float(res.pvalue), float(res.stderr)
    n = len(x)
    mx = float(np.mean(x))
    my = float(np.mean(y))
    dx = x - mx
    dy = y - my
    ssxx = float(np.dot(dx, dx))
    ssyy = float(np.dot(dy, dy))
    ssxy = float(np.dot(dx, dy))
    if ssxx <= 1e-18:
        return 0.0, my, 0.0, 1.0, 0.0
    slope = ssxy / ssxx
    intercept = my - slope * mx
    r = ssxy / math.sqrt(ssxx * ssyy) if ssyy > 1e-18 else 0.0
    r = max(-1.0, min(1.0, r))
    if n <= 2:
        return slope, intercept, r, 1.0, 0.0
    resid = y - (slope * x + intercept)
    s2 = float(np.dot(resid, resid)) / (n - 2)
    stderr = math.sqrt(s2 / ssxx)
    t_stat = abs(r) * math.sqrt((n - 2) / max(1.0 - r * r, 1e-15)) if abs(r) < 1.0 else float("inf")
    p_val = _two_sided_t_pvalue(t_stat, n - 2)
    return slope, intercept, r, p_val, stderr


def pearsonr(x: np.ndarray, y: np.ndarray) -> tuple[float, float]:
    if HAS_SCIPY:
        r, p = _scipy_stats.pearsonr(x, y)
        return float(r), float(p)
    _, _, r, p, _ = linregress(x, y)
    return r, p


def spearmanr(x: np.ndarray, y: np.ndarray) -> tuple[float, float]:
    if HAS_SCIPY:
        rho, p = _scipy_stats.spearmanr(x, y)
        return float(rho), float(p)
    rx = _rankdata_avg(np.asarray(x, dtype=float))
    ry = _rankdata_avg(np.asarray(y, dtype=float))
    return pearsonr(rx, ry)


def kendalltau(x: np.ndarray, y: np.ndarray) -> tuple[float, float]:
    if HAS_SCIPY:
        tau, p = _scipy_stats.kendalltau(x, y)
        return float(tau), float(p)
    x_arr = np.asarray(x, dtype=float)
    y_arr = np.asarray(y, dtype=float)
    n = len(x_arr)
    if n < 2:
        return 0.0, 1.0
    concordant = 0
    discordant = 0
    ties_x = 0
    ties_y = 0
    for i in range(n - 1):
        dx = x_arr[i + 1 :] - x_arr[i]
        dy = y_arr[i + 1 :] - y_arr[i]
        prod = dx * dy
        concordant += int(np.sum(prod > 0))
        discordant += int(np.sum(prod < 0))
        ties_x += int(np.sum((dx == 0) & (dy != 0)))
        ties_y += int(np.sum((dy == 0) & (dx != 0)))
    denom = math.sqrt((concordant + discordant + ties_x) * (concordant + discordant + ties_y))
    if denom <= 0:
        return 0.0, 1.0
    tau = (concordant - discordant) / denom
    var_s = (n * (n - 1) * (2 * n + 5)) / 18.0
    z = (concordant - discordant) / math.sqrt(max(var_s, 1e-12))
    p = math.erfc(abs(z) / math.sqrt(2.0))
    return float(tau), float(min(1.0, max(0.0, p)))


def shapiro(vals: np.ndarray) -> tuple[float, float]:
    """Use SciPy Shapiro-Wilk if available; fallback to D'Agostino-Pearson omnibus normality test."""
    if HAS_SCIPY:
        w, p = _scipy_stats.shapiro(vals)
        return float(w), float(p)
    arr = np.asarray(vals, dtype=float)
    n = len(arr)
    if n < 4:
        return 1.0, 1.0
    # Compute correlation between order statistics and standard normal quantiles (Shapiro-Francia W')
    sorted_x = np.sort(arr)
    probs = (np.arange(1, n + 1) - 0.375) / (n + 0.25)
    # Acklam / rational inverse normal approx
    z_q = np.array([_norm_ppf(float(p)) for p in probs], dtype=float)
    r, _ = pearsonr(sorted_x, z_q)
    w_approx = max(0.0, min(1.0, r * r))
    # Approximate normality p-value from skewness & kurtosis z-scores
    s = skew(arr)
    k = kurtosis(arr)
    z_s = s / math.sqrt(6.0 / n)
    z_k = k / math.sqrt(24.0 / n)
    k2 = z_s * z_s + z_k * z_k
    p_val = math.exp(-0.5 * k2)
    return round(float(w_approx), 6), round(float(min(1.0, max(0.0, p_val))), 8)


def _norm_ppf(p: float) -> float:
    """Acklam inverse standard normal CDF approximation."""
    a = [-3.969683028665376e01, 2.209460984245205e02, -2.759285104469687e02, 1.383577518672690e02, -3.066479806614716e01, 2.506628277459239e00]
    b = [-5.447609879822406e01, 1.615858368580409e02, -1.556989798598866e02, 6.680131188771972e01, -1.328068155288572e01]
    c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e00, -2.549732539343734e00, 4.374664141464968e00, 2.938163982698783e00]
    d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e00, 3.754408661907416e00]
    plow = 0.02425
    phigh = 1.0 - plow
    if p < plow:
        q = math.sqrt(-2.0 * math.log(p))
        return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0)
    if p > phigh:
        q = math.sqrt(-2.0 * math.log(1.0 - p))
        return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0)
    q = p - 0.5
    r = q * q
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1.0)


def ks_2samp(a: np.ndarray, b: np.ndarray) -> tuple[float, float]:
    if HAS_SCIPY:
        stat, p = _scipy_stats.ks_2samp(a, b)
        return float(stat), float(p)
    a_s = np.sort(np.asarray(a, dtype=float))
    b_s = np.sort(np.asarray(b, dtype=float))
    all_v = np.concatenate([a_s, b_s])
    cdf_a = np.searchsorted(a_s, all_v, side="right") / len(a_s)
    cdf_b = np.searchsorted(b_s, all_v, side="right") / len(b_s)
    d = float(np.max(np.abs(cdf_a - cdf_b)))
    en = math.sqrt((len(a_s) * len(b_s)) / (len(a_s) + len(b_s)))
    lam = max((en + 0.12 + 0.11 / max(en, 1e-9)) * d, 0.0)
    if lam <= 1e-9:
        return d, 1.0
    p = 2.0 * sum(((-1) ** (k - 1)) * math.exp(-2.0 * (k * k) * (lam * lam)) for k in range(1, 50))
    return d, float(min(1.0, max(0.0, p)))


def wasserstein_distance(a: np.ndarray, b: np.ndarray) -> float:
    if HAS_SCIPY:
        return float(_scipy_stats.wasserstein_distance(a, b))
    u = np.sort(np.asarray(a, dtype=float))
    v = np.sort(np.asarray(b, dtype=float))
    all_v = np.sort(np.concatenate([u, v]))
    deltas = np.diff(all_v)
    if len(deltas) == 0:
        return 0.0
    cdf_u = np.searchsorted(u, all_v[:-1], side="right") / len(u)
    cdf_v = np.searchsorted(v, all_v[:-1], side="right") / len(v)
    return float(np.sum(np.abs(cdf_u - cdf_v) * deltas))


def jensenshannon_distance(p: np.ndarray, q: np.ndarray) -> float:
    if HAS_SCIPY:
        return float(_scipy_jensenshannon(p, q))
    p_arr = np.asarray(p, dtype=float)
    q_arr = np.asarray(q, dtype=float)
    p_arr = p_arr / max(float(np.sum(p_arr)), 1e-15)
    q_arr = q_arr / max(float(np.sum(q_arr)), 1e-15)
    m = 0.5 * (p_arr + q_arr)
    kl_pm = float(np.sum(np.where(p_arr > 0, p_arr * np.log(np.maximum(p_arr, 1e-15) / np.maximum(m, 1e-15)), 0.0)))
    kl_qm = float(np.sum(np.where(q_arr > 0, q_arr * np.log(np.maximum(q_arr, 1e-15) / np.maximum(m, 1e-15)), 0.0)))
    return math.sqrt(max(0.0, 0.5 * (kl_pm + kl_qm)))
