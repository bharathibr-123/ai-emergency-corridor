"""Benchmark: QAOA (plain, CVaR, warm-start) against classical solvers on random rush-hour instances of growing size.

    python -m optimizer.benchmark --sizes 4 6 8 10 12 --instances 30 --out docs/results

Resumable (finished instances are cached in raw.jsonl), so it can be run in chunks. Writes results.md (tables with 95%
confidence intervals and paired tests), results.csv and three charts (benchmark.svg, enrichment.svg, runtime.svg).
Quality = (worst - cost) / (worst - optimum): 1.0 is optimal.
"""
from __future__ import annotations

import argparse
import csv
import json
import time
from collections import defaultdict
from pathlib import Path

import numpy as np

from . import stats
from .model import build_instance
from .runner import run_all

ENR_FLOOR = 0.05
EXACT = "Brute force (exact)"
RANDOM = "Random sampling (same shots)"
CLASSICAL = ["Fixed-time (keep current)", "Greedy (independent junctions)", "Greedy + local search", "Simulated annealing", RANDOM]
QUANTUM = ["QAOA p=1", "QAOA p=2", "QAOA p=3", "QAOA-CVaR p=2", "Warm-start QAOA p=2"]
COLORS = {"Fixed-time (keep current)": "#94a3b8", "Greedy (independent junctions)": "#f59e0b", "Greedy + local search": "#10b981",
          "Simulated annealing": "#2563eb", RANDOM: "#64748b", "QAOA p=1": "#d8b4fe", "QAOA p=2": "#a855f7", "QAOA p=3": "#7e22ce",
          "QAOA-CVaR p=2": "#db2777", "Warm-start QAOA p=2": "#0d9488", EXACT: "#0f172a"}


# ------------------------------------------------------------------ running
def collect(sizes, instances, p, raw: Path) -> dict:
    done = {}
    if raw.exists():
        for line in raw.read_text().splitlines():
            r = json.loads(line)
            done[(r["n"], r["seed"])] = r["res"]
    for n in sizes:
        for seed in range(instances):
            if (n, seed) in done:
                continue
            t0 = time.time()
            res = run_all(build_instance(n, seed, n_ev=1), p, seed, variants=True, variant_p=2)
            res.pop("instance")
            done[(n, seed)] = res
            with open(raw, "a") as f:
                f.write(json.dumps({"n": n, "seed": seed, "res": res}) + "\n")
            print(f"n={n} seed={seed} done in {time.time() - t0:.1f}s", flush=True)
    return done


def table(done, sizes, instances) -> dict:
    """{(n, method): {metric: list over instances}}"""
    agg = defaultdict(lambda: defaultdict(list))
    for n in sizes:
        for seed in range(instances):
            r = done[(n, seed)]
            for m in r["methods"]:
                g = agg[(n, m["name"])]
                g["ratio"].append(m["ratio"])
                g["ms"].append(m["ms"])
                g["opt"].append(abs(m["cost"] - r["optimum"]) < 1e-6)
                g["ev"].append(m["ev_served"])
                if "p_optimal" in m:
                    g["p"].append(max(m["p_optimal"], 1e-5))
                    g["enr"].append(max(m["enrichment"], ENR_FLOOR))       # a total miss counts as "very bad", not as log(0)
    return agg


# ------------------------------------------------------------------ charts
def chart(path: Path, title: str, xs, series, ylabel: str, ymin: float, ymax: float, log: bool = False, ticks=None):
    W, H, L, R, T, B = 820, 400, 66, 215, 34, 52
    f = (lambda v: np.log10(max(v, 1e-12))) if log else (lambda v: v)
    y = lambda v: T + (H - T - B) * (1 - (f(min(max(v, ymin), ymax)) - f(ymin)) / (f(ymax) - f(ymin)))
    x = lambda k: L + (W - L - R) * (k + 0.5) / len(xs)
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="system-ui,sans-serif" font-size="12">',
         f'<rect width="{W}" height="{H}" fill="white"/><text x="{L}" y="20" font-size="14" font-weight="600" fill="#0f172a">{title}</text>']
    for g in ticks or np.linspace(ymin, ymax, 5):
        o.append(f'<line x1="{L}" x2="{W - R}" y1="{y(g):.1f}" y2="{y(g):.1f}" stroke="#e2e8f0"/><text x="{L - 8}" y="{y(g) + 4:.1f}" text-anchor="end" fill="#475569">{g:g}</text>')
    for k, n in enumerate(xs):
        o.append(f'<text x="{x(k):.1f}" y="{H - B + 20}" text-anchor="middle" fill="#475569">{n}</text>')
    o.append(f'<text x="{(L + W - R) / 2}" y="{H - 10}" text-anchor="middle" fill="#0f172a">junctions (= qubits)</text>')
    o.append(f'<text x="16" y="{H / 2}" transform="rotate(-90 16 {H / 2})" text-anchor="middle" fill="#0f172a">{ylabel}</text>')
    for ci, s in enumerate(series):
        pts = [(x(k), y(v[0]), y(v[1]), y(v[2])) for k, v in enumerate(s["pts"]) if v is not None]
        dash = ' stroke-dasharray="5 4"' if s.get("dash") else ""
        o.append(f'<polyline fill="none" stroke="{s["color"]}" stroke-width="2.2"{dash} points="{" ".join(f"{a:.1f},{b:.1f}" for a, b, _, _ in pts)}"/>')
        for a, b, lo, hi in pts:
            o.append(f'<line x1="{a:.1f}" x2="{a:.1f}" y1="{lo:.1f}" y2="{hi:.1f}" stroke="{s["color"]}" stroke-width="1.3" opacity=".7"/><circle cx="{a:.1f}" cy="{b:.1f}" r="3.2" fill="{s["color"]}"/>')
        o.append(f'<rect x="{W - R + 14}" y="{T + 8 + ci * 21}" width="12" height="12" fill="{s["color"]}"/><text x="{W - R + 32}" y="{T + 18 + ci * 21}" fill="#0f172a">{s["name"]}</text>')
    o.append("</svg>")
    path.write_text("\n".join(o), encoding="utf-8")


def make_series(agg, sizes, names, metric, ci):
    return [{"name": nm, "color": COLORS[nm], "dash": nm.startswith(("QAOA", "Warm")),
             "pts": [ci(agg[(n, nm)][metric]) if (n, nm) in agg and agg[(n, nm)][metric] else None for n in sizes]} for nm in names]


# ------------------------------------------------------------------ reports
def report(done, sizes, instances, out: Path):
    agg = table(done, sizes, instances)
    md = [f"# Benchmark results\n\n{instances} random rush-hour instances per size, one ambulance each. Intervals are 95% (bootstrap for means, "
          "Wilson for proportions). Quality 1.00 = optimal. QAOA answers are the best of 1,024 simulated shots, so the fair quantum measures "
          "are P(measure optimum) and the enrichment over uniform guessing (geometric mean; enrichments below 0.05x are floored at 0.05x so a total miss counts as very bad instead of breaking the average).\n"]
    md += ["## 1. Solution quality and cost\n", "| Junctions | Method | Quality [95% CI] | Solved optimally [95% CI] | Ambulance served | Mean time (ms) |", "|---|---|---|---|---|---|"]
    rows = []
    for n in sizes:
        for nm in [EXACT] + CLASSICAL + QUANTUM:
            g = agg.get((n, nm))
            if not g:
                continue
            q, opt = stats.bootstrap_ci(g["ratio"]), stats.wilson(int(sum(g["opt"])), len(g["opt"]))
            md.append(f"| {n} | {nm} | {stats.fmt_ci(*q)} | {stats.fmt_ci(*opt, pct=True)} | {100 * np.mean(g['ev']):.0f}% | {np.mean(g['ms']):.1f} |")
            rows.append({"n": n, "method": nm, "quality": q[0], "q_lo": q[1], "q_hi": q[2], "optimal_rate": opt[0], "opt_lo": opt[1],
                         "opt_hi": opt[2], "ms": float(np.mean(g["ms"]))})
    md += ["\n## 2. Quantum measurements: probability of measuring an optimum\n",
           "| Junctions | Method | P(optimum), geometric mean [95% CI] | Enrichment over guessing [95% CI] |", "|---|---|---|---|"]
    for n in sizes:
        for nm in QUANTUM:
            g = agg.get((n, nm))
            if g and g["p"]:
                md.append(f"| {n} | {nm} | {stats.fmt_ci(*stats.geometric_mean_ci(g['p']), d=4)} | {stats.fmt_ci(*stats.geometric_mean_ci(g['enr']), d=1)}x |")
    md += ["\n## 3. Paired comparisons (same instances)\n",
           "Positive = the first method is better. Quality differences are in quality units; enrichment differences are log2 ratios "
           "(+1 = twice as likely to measure an optimum). p = two-sided Wilcoxon signed-rank test (blank when fewer than 5 pairs differ).\n",
           "| Junctions | Comparison | Mean difference [95% CI] | p | Wins / losses |", "|---|---|---|---|---|"]
    pairs = [("QAOA p=3 vs random sampling (quality)", "QAOA p=3", RANDOM, "ratio", False),
             ("QAOA p=3 vs simulated annealing (quality)", "QAOA p=3", "Simulated annealing", "ratio", False),
             ("QAOA p=3 vs p=1 (log2 enrichment)", "QAOA p=3", "QAOA p=1", "enr", True),
             ("CVaR-QAOA vs plain, p=2 (log2 enrichment)", "QAOA-CVaR p=2", "QAOA p=2", "enr", True),
             ("Warm-start vs plain, p=2 (log2 enrichment)", "Warm-start QAOA p=2", "QAOA p=2", "enr", True)]
    for label, a, b, metric, lg in pairs:
        for n in sizes:
            if (n, a) not in agg or (n, b) not in agg:                       # e.g. a run with fewer QAOA layers
                continue
            x, y = agg[(n, a)][metric], agg[(n, b)][metric]
            if lg:
                x, y = np.log2(x), np.log2(y)
            r = stats.paired_difference(x, y)
            pval = "" if np.isnan(r["p"]) else format(r["p"], ".3g")
            md.append(f"| {n} | {label} | {stats.fmt_ci(r['mean'], r['lo'], r['hi'], d=3)} | {pval} | {r['wins']} / {r['losses']} |")
    md += ["\n## 4. Scaling with problem size\n", "Fit of mean runtime to `time = a * 2^(k * junctions)`:\n", "| Method | k | growth per extra junction | R² |", "|---|---|---|---|"]
    for nm in [EXACT, "Simulated annealing", "QAOA p=1", "QAOA p=3", "QAOA-CVaR p=2", "Warm-start QAOA p=2"]:
        if any((n, nm) not in agg for n in sizes):
            continue
        f = stats.exp_fit(sizes, [np.mean(agg[(n, nm)]["ms"]) for n in sizes])
        md.append(f"| {nm} | {f['k']:.2f} | x{f['factor_per_junction']:.2f} | {f['r2']:.2f} |")
    md.append("\nAnnealing time grows roughly linearly with the number of junctions, while state-vector simulation of QAOA (and brute force) grows "
              "exponentially: that is the simulation cost, not a property of real quantum hardware.")
    (out / "results.md").write_text("\n".join(md), encoding="utf-8")
    with open(out / "results.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    ci_q = lambda v: stats.bootstrap_ci(v)
    chart(out / "benchmark.svg", "Solution quality vs problem size (95% CI)", sizes,
          make_series(agg, sizes, CLASSICAL + ["QAOA p=3", "QAOA-CVaR p=2", "Warm-start QAOA p=2"], "ratio", ci_q), "mean quality (1 = optimal)", 0.4, 1.0, ticks=[0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0])
    gm = lambda v: stats.geometric_mean_ci(v)
    chart(out / "enrichment.svg", "How much more often QAOA measures an optimum than guessing (95% CI)", sizes,
          make_series(agg, sizes, QUANTUM, "enr", gm), "enrichment (x, log scale)", 1, 300, log=True, ticks=[1, 3, 10, 30, 100, 300])
    ms = lambda v: (float(np.mean(v)),) * 3
    chart(out / "runtime.svg", "Runtime vs problem size (mean per instance)", sizes,
          make_series(agg, sizes, [EXACT, "Simulated annealing", "QAOA p=1", "QAOA p=3", "QAOA-CVaR p=2", "Warm-start QAOA p=2"], "ms", ms),
          "milliseconds (log scale)", 0.1, 10000, log=True, ticks=[0.1, 1, 10, 100, 1000, 10000])
    return "\n".join(md)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sizes", type=int, nargs="+", default=[4, 6, 8, 10, 12])
    ap.add_argument("--instances", type=int, default=30)
    ap.add_argument("--p", type=int, default=3)
    ap.add_argument("--out", default="docs/results")
    ap.add_argument("--report-only", action="store_true", help="skip running; rebuild the reports from raw.jsonl")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    raw = out / "raw.jsonl"
    done = collect([] if a.report_only else a.sizes, a.instances, a.p, raw) if not a.report_only else None
    if a.report_only:
        done = {(r["n"], r["seed"]): r["res"] for r in map(json.loads, raw.read_text().splitlines())}
    missing = [(n, s) for n in a.sizes for s in range(a.instances) if (n, s) not in done]
    if missing:
        raise SystemExit(f"{len(missing)} instances still missing; run again to continue")
    print(report(done, a.sizes, a.instances, out))


if __name__ == "__main__":
    main()
