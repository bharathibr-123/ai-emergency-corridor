"""Run every method on one instance and return a JSON-friendly comparison."""
from __future__ import annotations

import warnings

import numpy as np

from . import classical
from .model import Instance, ev_served, to_qubo
from .qaoa import MAX_QUBITS, run_qaoa
from .variants import run_variants

warnings.filterwarnings("ignore", message=".*(splu|spsolve).*")
EXACT_LIMIT = 20


def _py(o):
    """Recursively convert NumPy scalars/arrays so the result is JSON-serialisable."""
    if isinstance(o, dict):
        return {k: _py(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_py(v) for v in o]
    if isinstance(o, np.generic):
        return o.item()
    if isinstance(o, np.ndarray):
        return o.tolist()
    return o


def run_all(inst: Instance, p_max: int = 3, seed: int = 0, shots: int = 1024, qaoa: bool = True, variants: bool = False,
            variant_p: int = 2) -> dict:
    n, q = inst.n, to_qubo(inst)
    exact = n <= EXACT_LIMIT
    methods, costs, cmin, cmax = [], None, None, None
    if exact:
        bf, cmin, cmax, costs = classical.brute_force(q, n)
        methods.append(bf)
    methods += [classical.fixed_time(inst, q), classical.greedy(q, n), classical.greedy_local_search(q, n),
                classical.simulated_annealing(q, n, seed), classical.random_sampling(q, n, shots, seed)]
    if qaoa and n <= MAX_QUBITS:
        methods += run_qaoa(q, n, p_max, seed, shots, costs, cmin, cmax)
        if variants:
            methods += run_variants(q, n, variant_p, seed, shots, costs, cmin, cmax)
    best = min(m["cost"] for m in methods)
    lo = cmin if exact else best
    hi = cmax if exact else max(m["cost"] for m in methods)
    for m in methods:
        m["ratio"] = round((hi - m["cost"]) / (hi - lo), 4) if hi > lo else 1.0   # 1.0 = optimal (best known if n > 20)
        m["ev_served"] = ev_served(inst, m["phases"])
        m["cost"] = round(m["cost"], 3)
    return _py({"n": n, "exact": exact, "qaoa_run": bool(qaoa and n <= MAX_QUBITS), "optimum": round(lo, 3) if exact else None,
            "worst": round(hi, 3), "methods": methods,
            "instance": {"codes": inst.codes, "edges": [[i, j, o] for i, j, o in inst.edges],
                         "q_ns": inst.q_ns.tolist(), "q_ew": inst.q_ew.tolist(), "current": inst.current.tolist(),
                         "ev": [[i, need, urg] for i, need, urg in inst.ev]}})
