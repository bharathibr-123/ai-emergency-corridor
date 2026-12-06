"""Classical baselines for the signal-phase problem."""
from __future__ import annotations

import time

import numpy as np

from .model import Instance, Qubo, cost_batch, cost_of, cost_vector


def _result(name, q, x, t0, **extra):
    x = [int(v) for v in x]
    return {"name": name, "kind": "classical", "cost": cost_of(q, x), "phases": x,
            "ms": round((time.perf_counter() - t0) * 1000, 2), **extra}


def brute_force(q: Qubo, n: int):
    """Exact optimum (feasible up to ~20 junctions). Also returns the cost range used for approximation ratios."""
    t0 = time.perf_counter()
    c = cost_vector(q, n)
    k = int(np.argmin(c))
    x = [(k >> i) & 1 for i in range(n)]
    return _result("Brute force (exact)", q, x, t0, optimal=True), float(c.min()), float(c.max()), c


def fixed_time(inst: Instance, q: Qubo):
    t0 = time.perf_counter()
    return _result("Fixed-time (keep current)", q, inst.current, t0)


def _local_best(q: Qubo, n: int):
    """Each junction picks the phase that is best on its own (queues, switching, ambulance), ignoring neighbours."""
    return [1 if q.a[i] < 0 else 0 for i in range(n)]


def greedy(q: Qubo, n: int):
    t0 = time.perf_counter()
    return _result("Greedy (independent junctions)", q, _local_best(q, n), t0)


def _neighbors(q: Qubo, n: int):
    nb = [[] for _ in range(n)]
    for (i, j), v in q.b.items():
        nb[i].append((j, v))
        nb[j].append((i, v))
    return nb


def greedy_local_search(q: Qubo, n: int):
    t0 = time.perf_counter()
    x = np.array(_local_best(q, n), dtype=float)
    nb = _neighbors(q, n)
    improved, flips = True, 0
    while improved:
        improved = False
        for i in range(n):
            delta = (1 - 2 * x[i]) * (q.a[i] + sum(v * x[j] for j, v in nb[i]))
            if delta < -1e-12:
                x[i] = 1 - x[i]
                improved = True
                flips += 1
    return _result("Greedy + local search", q, x, t0, flips=flips)


def simulated_annealing(q: Qubo, n: int, seed: int = 0, sweeps: int = 300, restarts: int = 4):
    t0 = time.perf_counter()
    rng = np.random.default_rng(seed)
    nb = _neighbors(q, n)
    scale = float(np.mean(np.abs(q.a)) + 1e-9) + sum(abs(v) for v in q.b.values()) / max(len(q.b), 1)
    best_x, best_c = None, np.inf
    for _ in range(restarts):
        x = rng.integers(0, 2, n).astype(float)
        for s in range(sweeps):
            T = scale * (0.01 ** (s / (sweeps - 1))) if sweeps > 1 else scale
            for i in rng.permutation(n):
                delta = (1 - 2 * x[i]) * (q.a[i] + sum(v * x[j] for j, v in nb[i]))
                if delta <= 0 or rng.random() < np.exp(-delta / T):
                    x[i] = 1 - x[i]
        c = cost_of(q, x)
        if c < best_c:
            best_x, best_c = x.copy(), c
    return _result("Simulated annealing", q, best_x, t0, sweeps=sweeps, restarts=restarts)


def random_sampling(q: Qubo, n: int, shots: int = 1024, seed: int = 0):
    """Control for QAOA: draw `shots` uniformly random assignments and keep the best. On small problems this alone
    finds the optimum, so QAOA is only impressive if it beats it at equal shots (it is compared by P(optimum))."""
    t0 = time.perf_counter()
    X = np.random.default_rng(seed + 99).integers(0, 2, (shots, n)).astype(float)
    return _result("Random sampling (same shots)", q, X[int(np.argmin(cost_batch(q, X)))], t0, shots=shots)
