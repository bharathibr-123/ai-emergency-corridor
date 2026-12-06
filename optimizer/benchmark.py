"""Benchmark: QAOA vs classical solvers on random rush-hour instances of growing size.

    python -m optimizer.benchmark --sizes 4 6 8 10 12 --instances 10 --out docs/results
Writes results.csv, results.md and benchmark.svg. Ratio = (worst - cost) / (worst - optimum): 1.0 means optimal.
"""
from __future__ import annotations

import argparse
import csv
import json
import time
from collections import defaultdict
from pathlib import Path

import numpy as np

from .model import build_instance
from .runner import run_all

ORDER = ["Fixed-time (keep current)", "Greedy (independent junctions)", "Greedy + local search", "Simulated annealing", "Random sampling (same shots)",
         "QAOA p=1", "QAOA p=2", "QAOA p=3"]


def svg_chart(table: dict, sizes: list, path: Path):
    W, H, L, R, T, B = 760, 380, 60, 190, 20, 50
    colors = ["#94a3b8", "#f59e0b", "#10b981", "#2563eb", "#64748b", "#c084fc", "#a855f7", "#7e22ce"]
    ys = lambda v: T + (H - T - B) * (1 - (v - 0.4) / 0.6)
    xs = lambda k: L + (W - L - R) * k / max(len(sizes) - 1, 1)
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="system-ui,sans-serif" font-size="12">',
         f'<rect width="{W}" height="{H}" fill="white"/>']
    for g in (0.4, 0.6, 0.8, 1.0):
        o.append(f'<line x1="{L}" x2="{W-R}" y1="{ys(g)}" y2="{ys(g)}" stroke="#e2e8f0"/><text x="{L-8}" y="{ys(g)+4}" text-anchor="end" fill="#475569">{g}</text>')
    for k, n in enumerate(sizes):
        o.append(f'<text x="{xs(k)}" y="{H-B+20}" text-anchor="middle" fill="#475569">{n}</text>')
    o.append(f'<text x="{(L+W-R)/2}" y="{H-8}" text-anchor="middle" fill="#0f172a">junctions (= qubits)</text>')
    o.append(f'<text x="14" y="{H/2}" transform="rotate(-90 14 {H/2})" text-anchor="middle" fill="#0f172a">mean solution quality (1 = optimal)</text>')
    for ci, name in enumerate(ORDER):
        pts = [(xs(k), ys(max(0.4, table[(n, name)]))) for k, n in enumerate(sizes) if (n, name) in table]
        dash = ' stroke-dasharray="5 4"' if name.startswith("QAOA") else ""
        o.append(f'<polyline fill="none" stroke="{colors[ci]}" stroke-width="2.2"{dash} points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}"/>')
        for x, y in pts:
            o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.2" fill="{colors[ci]}"/>')
        o.append(f'<rect x="{W-R+14}" y="{T+10+ci*22}" width="12" height="12" fill="{colors[ci]}"/><text x="{W-R+32}" y="{T+20+ci*22}" fill="#0f172a">{name}</text>')
    o.append("</svg>")
    path.write_text("\n".join(o), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sizes", type=int, nargs="+", default=[4, 6, 8, 10, 12])
    ap.add_argument("--instances", type=int, default=10)
    ap.add_argument("--p", type=int, default=3)
    ap.add_argument("--out", default="docs/results")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    raw = out / "raw.jsonl"                          # resumable: finished instances are cached here
    done = {}
    if raw.exists():
        for line in raw.read_text().splitlines():
            r = json.loads(line)
            done[(r["n"], r["seed"])] = r["res"]
    for n in a.sizes:
        for seed in range(a.instances):
            if (n, seed) in done:
                continue
            t0 = time.time()
            res = run_all(build_instance(n, seed, n_ev=1), a.p, seed)
            res.pop("instance")
            done[(n, seed)] = res
            with open(raw, "a") as f:
                f.write(json.dumps({"n": n, "seed": seed, "res": res}) + "\n")
            print(f"n={n} seed={seed} done in {time.time()-t0:.1f}s", flush=True)
    rows, agg = [], defaultdict(lambda: defaultdict(list))
    for n in a.sizes:
        for seed in range(a.instances):
            r = done[(n, seed)]
            for m in r["methods"]:
                rows.append({"n": n, "seed": seed, "method": m["name"], "cost": m["cost"], "ratio": m["ratio"], "ms": m["ms"],
                             "ev_served": m["ev_served"], "p_optimal": m.get("p_optimal", ""), "enrichment": m.get("enrichment", ""), "is_optimal": abs(m["cost"] - r["optimum"]) < 1e-6})
                g = agg[(n, m["name"])]
                g["ratio"].append(m["ratio"]); g["ms"].append(m["ms"]); g["opt"].append(abs(m["cost"] - r["optimum"]) < 1e-6)
                g["ev"].append(m["ev_served"]); g["pq"].append(m.get("p_optimal", np.nan)); g["en"].append(m.get("enrichment", np.nan))
    with open(out / "results.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    table = {k: float(np.mean(v["ratio"])) for k, v in agg.items()}
    md = [f"Mean over {a.instances} random rush-hour instances per size (ratio 1.00 = optimal; 'opt%' = share of instances solved exactly).\n",
          "| Junctions | Method | Mean ratio | Optimal found | Ambulance served | Mean time (ms) | P(measure optimum) | x better than guessing |", "|---|---|---|---|---|---|---|---|"]
    for n in a.sizes:
        for name in ["Brute force (exact)"] + ORDER:
            if (n, name) not in agg:
                continue
            g = agg[(n, name)]
            pq = np.nanmean(g["pq"]) if not np.all(np.isnan(g["pq"])) else None
            en = np.nanmean(g["en"]) if not np.all(np.isnan(g["en"])) else None
            md.append(f"| {n} | {name} | {np.mean(g['ratio']):.3f} | {100*np.mean(g['opt']):.0f}% | {100*np.mean(g['ev']):.0f}% | {np.mean(g['ms']):.1f} | {'' if pq is None else f'{pq:.4f}'} | {'' if en is None else f'{en:.1f}x'} |")
    (out / "results.md").write_text("\n".join(md), encoding="utf-8")
    svg_chart(table, a.sizes, out / "benchmark.svg")
    print("\n".join(md))


if __name__ == "__main__":
    main()
