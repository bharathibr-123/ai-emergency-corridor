"""Cost of simulating QAOA on a classical computer as the number of qubits grows (why this project stops at 14-16 qubits).

    python -m optimizer.scaling --min 8 --max 20 --out docs/results
Times one full QAOA layer (cost phase + mixer on every qubit) on an exact state-vector and fits time = a * 2^(k n).
"""
from __future__ import annotations

import argparse
import time
from pathlib import Path

import numpy as np

from . import stats
from .benchmark import chart
from .qaoa import numpy_state


def measure(n: int, repeats: int = 3) -> tuple[float, float]:
    diag = np.random.default_rng(n).random(2 ** n)
    best = float("inf")
    for _ in range(repeats):
        t0 = time.perf_counter()
        numpy_state(diag, n, [0.7], [0.3])
        best = min(best, time.perf_counter() - t0)
    return best * 1000, 2 ** n * 16 / 1e6                       # milliseconds, state-vector megabytes (complex128)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--min", type=int, default=8)
    ap.add_argument("--max", type=int, default=20)
    ap.add_argument("--out", default="docs/results")
    a = ap.parse_args()
    ns = list(range(a.min, a.max + 1, 2))
    rows = [(n, *measure(n)) for n in ns]
    fit = stats.exp_fit([r[0] for r in rows], [r[1] for r in rows])
    md = ["# Cost of simulating QAOA on a classical computer\n", "| Qubits | One QAOA layer (ms) | State vector (MB) |", "|---|---|---|"]
    md += [f"| {n} | {ms:.1f} | {mb:.2f} |" for n, ms, mb in rows]
    md.append(f"\nFit: time = a * 2^({fit['k']:.2f} n), R² = {fit['r2']:.3f}. Every extra qubit multiplies simulation time by about "
              f"{fit['factor_per_junction']:.2f} and doubles the memory; at 30 qubits the state vector alone needs 16 GB.")
    out = Path(a.out)
    (out / "simulation_cost.md").write_text("\n".join(md), encoding="utf-8")
    chart(out / "simulation_cost.svg", "Classical simulation cost of one QAOA layer", ns,
          [{"name": "state-vector simulation", "color": "#7e22ce", "pts": [(ms, ms, ms) for _, ms, _ in rows]}],
          "milliseconds (log scale)", 0.1, 100000, log=True, ticks=[0.1, 1, 10, 100, 1000, 10000, 100000])
    print("\n".join(md))


if __name__ == "__main__":
    main()
