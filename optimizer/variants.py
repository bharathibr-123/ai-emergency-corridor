"""Improved QAOA variants.

* CVaR-QAOA (Barkoutsos et al. 2020): tune the angles to minimise the mean of only the best alpha-fraction of the
  measurement distribution instead of the plain mean. Because the answer is the best sampled bit-string, the good tail is
  what matters, and this raises the probability of measuring an optimum.
* Warm-start QAOA (Egger et al. 2021): start not from the uniform superposition but from a state biased towards a classical
  solution (here: greedy + local search), with a matching mixer, so QAOA can only refine a good answer.

Both use the same cost layer as plain QAOA. NumPy simulates the tuning loop; the final circuit is built in Qiskit and run on
the exact state-vector (tests check that the two agree).
"""
from __future__ import annotations

import time

import numpy as np

from . import classical
from .model import Qubo, cost_of, to_ising
from .qaoa import _optimise, numpy_state

EPSILON = 0.25          # warm-start regularisation: keeps the start state away from a classical bit-string (avoids getting stuck)


# ------------------------------------------------------------------ CVaR
def cvar(probs: np.ndarray, diag_sorted_order: np.ndarray, diag: np.ndarray, alpha: float) -> float:
    """Mean cost of the best `alpha` fraction of probability mass (alpha = 1 gives the ordinary mean)."""
    ps, cs = probs[diag_sorted_order], diag[diag_sorted_order]
    cum = np.cumsum(ps)
    k = int(np.searchsorted(cum, alpha))
    k = min(k, len(ps) - 1)
    before = cum[k - 1] if k > 0 else 0.0
    return float((np.dot(ps[:k], cs[:k]) + (alpha - before) * cs[k]) / alpha)


def tune_cvar(diag: np.ndarray, n: int, p: int, seed: int, alpha: float = 0.25, prev=None):
    order = np.argsort(diag)

    def objective(v):
        psi = numpy_state(diag, n, v[:p], v[p:])
        return cvar(np.abs(psi) ** 2, order, diag, alpha)
    return _optimise(objective, p, seed, prev)


# ------------------------------------------------------------------ warm start
def warm_angles(x_star, eps: float = EPSILON) -> np.ndarray:
    c = np.clip(np.asarray(x_star, dtype=float), eps, 1 - eps)
    return 2 * np.arcsin(np.sqrt(c))                       # RY angle that prepares sqrt(1-c)|0> + sqrt(c)|1>


def _ry(t):
    return np.array([[np.cos(t / 2), -np.sin(t / 2)], [np.sin(t / 2), np.cos(t / 2)]], dtype=complex)


def _rz(phi):
    return np.diag([np.exp(-1j * phi / 2), np.exp(1j * phi / 2)])


def warm_state(diag: np.ndarray, n: int, gammas, betas, theta: np.ndarray) -> np.ndarray:
    psi = np.array([1.0 + 0j])
    for i in range(n):                                      # qubit i = bit i (least significant first)
        psi = np.kron(np.array([np.cos(theta[i] / 2), np.sin(theta[i] / 2)], dtype=complex), psi)
    for g, b in zip(gammas, betas, strict=True):
        psi = psi * np.exp(-1j * g * diag)
        t = psi.reshape([2] * n)
        for i in range(n):
            u = _ry(theta[i]) @ _rz(-2 * b) @ _ry(-theta[i])          # mixer whose ground state is the warm-start qubit
            t = np.moveaxis(np.tensordot(u, t, axes=([1], [n - 1 - i])), 0, n - 1 - i)
        psi = t.reshape(-1)
    return psi


def tune_warm(diag: np.ndarray, n: int, p: int, seed: int, theta: np.ndarray, prev=None):
    def objective(v):
        psi = warm_state(diag, n, v[:p], v[p:], theta)
        return float(np.real(np.vdot(psi, psi * diag)))
    zero = np.zeros(2 * p)
    return _optimise(objective, p, seed, prev, restarts=3, extra_starts=[zero + 0.05])


def build_warm_circuit(h, J, n: int, scale: float, gammas, betas, theta):
    """Warm-start QAOA circuit in Qiskit (no measurements)."""
    from qiskit import QuantumCircuit
    from qiskit.circuit.library import PauliEvolutionGate
    from qiskit.quantum_info import SparsePauliOp

    terms = [("Z", [i], float(h[i]) / scale) for i in range(n) if abs(h[i]) > 1e-12]
    terms += [("ZZ", [i, j], float(v) / scale) for (i, j), v in J.items() if abs(v) > 1e-12]
    op = SparsePauliOp.from_sparse_list(terms, num_qubits=n)
    qc = QuantumCircuit(n)
    for i in range(n):
        qc.ry(float(theta[i]), i)
    for g, b in zip(gammas, betas, strict=True):
        qc.append(PauliEvolutionGate(op, time=float(g)), range(n))
        for i in range(n):
            qc.ry(-float(theta[i]), i)
            qc.rz(-2 * float(b), i)
            qc.ry(float(theta[i]), i)
    return qc, len(terms)


def qiskit_probs(circuit) -> tuple[np.ndarray, dict]:
    from qiskit import transpile
    from qiskit.quantum_info import Statevector

    basis = transpile(circuit, basis_gates=["h", "rx", "ry", "rz", "cx"], optimization_level=1)
    ops = basis.count_ops()
    return Statevector(basis).probabilities(), {"qubits": circuit.num_qubits, "depth": basis.depth(), "cx": int(ops.get("cx", 0)),
                                                "gates": int(sum(ops.values()))}


# ------------------------------------------------------------------ runner
def _result(name, kind, q, n, probs, info, costs, cmin, diag, rng, shots, ms, evals, extra):
    samples = rng.choice(2 ** n, size=shots, p=probs / probs.sum())
    k = int(samples[np.argmin(costs[samples])])
    x = [(k >> i) & 1 for i in range(n)]
    optimal = costs <= cmin + 1e-9
    po = float(probs[optimal].sum())
    return {"name": name, "kind": "quantum", "variant": kind, "cost": cost_of(q, x), "phases": x, "ms": round(ms, 1),
            "expectation_ratio": round(1 - float(probs @ diag), 4), "p_optimal": round(po, 4),
            "enrichment": round(po * 2 ** n / int(optimal.sum()), 1), "evals": evals, "shots": shots, "circuit": info, **extra}


def run_variants(q: Qubo, n: int, p: int = 2, seed: int = 0, shots: int = 1024, costs=None, cmin=None, cmax=None, alpha: float = 0.25):
    """CVaR-QAOA and warm-start QAOA at depth p. Returns two result dicts (same format as run_qaoa)."""
    from .qaoa import qiskit_run
    scale = max(cmax - cmin, 1e-9)
    diag = (costs - cmin) / scale
    h, J, _ = to_ising(q, n)
    rng = np.random.default_rng(seed + 7)
    out = []
    t0 = time.perf_counter()
    params, _, evals = tune_cvar(diag, n, p, seed, alpha)
    probs, info = qiskit_run(h, J, n, scale, params[:p], params[p:])
    out.append(_result(f"QAOA-CVaR p={p}", "cvar", q, n, probs, info, costs, cmin, diag, rng, shots,
                       (time.perf_counter() - t0) * 1000, evals, {"p": p, "alpha": alpha,
                                                                 "gamma": [round(v, 4) for v in params[:p]], "beta": [round(v, 4) for v in params[p:]]}))
    t0 = time.perf_counter()
    start = classical.greedy_local_search(q, n)["phases"]
    theta = warm_angles(start)
    params, _, evals = tune_warm(diag, n, p, seed, theta)
    circ, _ = build_warm_circuit(h, J, n, scale, params[:p], params[p:], theta)
    probs, info = qiskit_probs(circ)
    out.append(_result(f"Warm-start QAOA p={p}", "warm", q, n, probs, info, costs, cmin, diag, rng, shots,
                       (time.perf_counter() - t0) * 1000, evals,
                       {"p": p, "start_cost": cost_of(q, start), "gamma": [round(v, 4) for v in params[:p]], "beta": [round(v, 4) for v in params[p:]]}))
    out[-1]["improved_over_start"] = bool(out[-1]["cost"] < out[-1]["start_cost"] - 1e-9)
    return out
