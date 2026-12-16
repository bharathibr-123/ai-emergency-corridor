"""Small statistics toolkit for the benchmark: confidence intervals, paired tests and scaling fits."""
from __future__ import annotations

import numpy as np
from scipy import stats as sps


def bootstrap_ci(x, stat=np.mean, n_boot: int = 4000, seed: int = 0, level: float = 0.95) -> tuple[float, float, float]:
    """(estimate, low, high): percentile bootstrap confidence interval of `stat` over the instances."""
    x = np.asarray(x, dtype=float)
    if len(x) == 0:
        return float("nan"), float("nan"), float("nan")
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(x), (n_boot, len(x)))
    boots = np.apply_along_axis(stat, 1, x[idx]) if stat is not np.mean else x[idx].mean(axis=1)
    a = (1 - level) / 2
    return float(stat(x)), float(np.quantile(boots, a)), float(np.quantile(boots, 1 - a))


def geometric_mean_ci(x, **kw) -> tuple[float, float, float]:
    """Geometric mean with bootstrap CI (the right average for ratios such as 'x times better than guessing')."""
    est, lo, hi = bootstrap_ci(np.log(np.clip(np.asarray(x, dtype=float), 1e-12, None)), **kw)
    return float(np.exp(est)), float(np.exp(lo)), float(np.exp(hi))


def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float, float]:
    """Wilson score interval for a proportion k/n (well behaved near 0% and 100%, unlike the normal approximation)."""
    if n == 0:
        return float("nan"), float("nan"), float("nan")
    p = k / n
    d = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / d
    half = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return float(p), float(max(0.0, centre - half)), float(min(1.0, centre + half))


def paired_difference(x, y, seed: int = 0) -> dict:
    """x - y per instance: mean difference with bootstrap CI and a two-sided Wilcoxon signed-rank p-value."""
    d = np.asarray(x, dtype=float) - np.asarray(y, dtype=float)
    est, lo, hi = bootstrap_ci(d, seed=seed)
    nz = d[np.abs(d) > 1e-12]
    p = float(sps.wilcoxon(nz).pvalue) if len(nz) >= 5 else float("nan")      # too few differing pairs for a meaningful test
    return {"mean": est, "lo": lo, "hi": hi, "p": p, "n": len(d), "n_differing": int(len(nz)),
            "wins": int((d > 1e-12).sum()), "losses": int((d < -1e-12).sum())}


def exp_fit(xs, ys) -> dict:
    """Fit y = a * 2^(k x): returns k (growth per extra junction), 2^k (growth factor) and R^2 of log2(y) against x."""
    xs, ys = np.asarray(xs, dtype=float), np.asarray(ys, dtype=float)
    r = sps.linregress(xs, np.log2(np.clip(ys, 1e-12, None)))
    return {"k": float(r.slope), "factor_per_junction": float(2 ** r.slope), "r2": float(r.rvalue ** 2)}


def fmt_ci(est: float, lo: float, hi: float, d: int = 3, pct: bool = False) -> str:
    if pct:
        return f"{100 * est:.0f}% [{100 * lo:.0f}, {100 * hi:.0f}]"
    return f"{est:.{d}f} [{lo:.{d}f}, {hi:.{d}f}]"
