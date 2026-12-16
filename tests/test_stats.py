import numpy as np
import pytest

from optimizer import stats


def test_bootstrap_ci_covers_true_mean_and_shrinks_with_n():
    rng = np.random.default_rng(1)
    small, big = rng.normal(5, 2, 20), rng.normal(5, 2, 400)
    e1, l1, h1 = stats.bootstrap_ci(small)
    e2, l2, h2 = stats.bootstrap_ci(big)
    assert l1 < e1 < h1 and l2 < e2 < h2 and l2 < 5 < h2
    assert (h2 - l2) < (h1 - l1) / 2
    assert stats.bootstrap_ci([])[0] != stats.bootstrap_ci([])[0]               # NaN for no data


def test_wilson_interval_is_sane_at_the_edges():
    p, lo, hi = stats.wilson(10, 10)
    assert p == 1 and hi == 1 and 0.65 < lo < 0.75                              # 10/10 is not "certainly 100%"
    p, lo, hi = stats.wilson(0, 30)
    assert p == 0 and lo == 0 and 0.08 < hi < 0.14
    assert stats.wilson(15, 30)[1] < 0.5 < stats.wilson(15, 30)[2]


def test_geometric_mean_ci():
    est, lo, hi = stats.geometric_mean_ci([2, 8, 4, 4, 2, 8])
    assert est == pytest.approx(4.0, rel=1e-6) and lo <= est <= hi


def test_paired_difference_detects_a_consistent_gain_and_not_noise():
    rng = np.random.default_rng(3)
    base = rng.normal(0.9, 0.05, 40)
    better = base + 0.03 + rng.normal(0, 0.005, 40)
    r = stats.paired_difference(better, base)
    assert r["lo"] > 0 and r["p"] < 0.001 and r["wins"] > r["losses"]
    same = stats.paired_difference(base + rng.normal(0, 0.01, 40), base)
    assert same["lo"] < 0 < same["hi"] and same["p"] > 0.05
    assert np.isnan(stats.paired_difference([1, 2], [1, 2])["p"])               # nothing differs: no test


def test_exponential_fit_recovers_growth_rate():
    xs = np.arange(4, 13)
    fit = stats.exp_fit(xs, 0.3 * 2 ** (0.9 * xs))
    assert fit["k"] == pytest.approx(0.9, abs=1e-9) and fit["r2"] == pytest.approx(1)
    assert fit["factor_per_junction"] == pytest.approx(2 ** 0.9)
