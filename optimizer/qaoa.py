"""QAOA for the signal-phase Ising problem.

Two cooperating simulators of the SAME circuit:
  * a fast exact NumPy state-vector (used inside the classical optimisation loop, thousands of evaluations), and
  * Qiskit (`QAOAAnsatz` + `Statevector`), which builds the real circuit with the optimised angles, is transpiled to
    the {h, rx, rz, cx} gate set to report depth and CNOT count, and provides the final state that is sampled.
tests/test_optimizer.py checks that both give the same energy.  Everything is a classical simulation of a quantum
computer: there is no quantum hardware and no quantum speed-up here.
"""
from __future__ import annotations

import time

import numpy as np
from scipy.optimize import minimize

from .model import Qubo, cost_of, cost_vector, to_ising

MAX_QUBITS = 16


def _mixer(psi: np.ndarray, n: int, beta: float) -> np.ndarray:
    """exp(-i beta sum X_i): an RX(2 beta) on every qubit."""
    c, s = np.cos(beta), -1j * np.sin(beta)
    t = psi.reshape([2] * n)
    for ax in range(n):
        t0, t1 = np.take(t, 0, axis=ax), np.take(t, 1, axis=ax)
        t = np.stack([c * t0 + s * t1, s * t0 + c * t1], axis=ax)
    return t.reshape(-1)


def numpy_state(diag: np.ndarray, n: int, gammas, betas) -> np.ndarray:
    psi = np.full(2 ** n, 2 ** (-n / 2), dtype=complex)
    for g, b in zip(gammas, betas, strict=True):
        psi = _mixer(psi * np.exp(-1j * g * diag), n, b)
    return psi


def _expectation(diag, n, params, p):
    psi = numpy_state(diag, n, params[:p], params[p:])
    return float(np.real(np.vdot(psi, psi * diag)))


def _optimise(fun, p: int, seed: int, prev: np.ndarray | None = None, restarts: int = 4, extra_starts=()):
    """Minimise fun(params) over the 2p angles (gamma_1..p, beta_1..p) with COBYLA from several starts.
    A depth-p run is warm-started with the interpolated depth p-1 optimum."""
    rng = np.random.default_rng(seed + 17 * p)
    starts = [np.concatenate([rng.uniform(0.2, 1.6, p), rng.uniform(0.1, 0.8, p)]) for _ in range(restarts)]
    starts += [np.asarray(x, dtype=float) for x in extra_starts]
    if prev is not None and p > 1:
        q = len(prev) // 2

        def ip(v):
            return np.interp(np.linspace(0, q - 1, p), np.arange(q), v) if q > 1 else np.full(p, v[0])

        starts.insert(0, np.concatenate([ip(prev[:q]), ip(prev[q:])]))
    best, evals = None, 0
    for x0 in starts:
        r = minimize(fun, x0, method="COBYLA", options={"maxiter": 180, "rhobeg": 0.4})
        evals += r.nfev
        if best is None or r.fun < best.fun:
            best = r
    return best.x, float(best.fun), evals


def optimise_angles(diag: np.ndarray, n: int, p: int, seed: int, prev: np.ndarray | None = None, restarts: int = 4):
    """Minimise the expected normalised cost <C> (standard QAOA)."""
    return _optimise(lambda v: _expectation(diag, n, v, p), p, seed, prev, restarts)


def build_circuit(h, J, n: int, scale: float, gammas, betas):
    """The QAOA circuit with its angles bound (no measurements)."""
    from qiskit.circuit.library import QAOAAnsatz
    from qiskit.quantum_info import SparsePauliOp

    terms = [("Z", [i], float(h[i]) / scale) for i in range(n) if abs(h[i]) > 1e-12]
    terms += [("ZZ", [i, j], float(v) / scale) for (i, j), v in J.items() if abs(v) > 1e-12]
    op = SparsePauliOp.from_sparse_list(terms, num_qubits=n)
    ansatz = QAOAAnsatz(cost_operator=op, reps=len(gammas))
    values = {}
    for prm in ansatz.parameters:
        kind, k = prm.name[0], int(prm.name.split("[")[1].rstrip("]"))
        values[prm] = gammas[k] if kind == "γ" else betas[k]
    return ansatz.assign_parameters(values), len(terms)


def qiskit_run(h, J, n: int, scale: float, gammas, betas):
    """Build and execute the QAOA circuit in Qiskit. Returns (probabilities, circuit info)."""
    from qiskit import transpile
    from qiskit.quantum_info import Statevector

    bound, n_terms = build_circuit(h, J, n, scale, gammas, betas)
    # Execute the gate-level circuit (h/rx/rz/cx): far faster than evolving the PauliEvolutionGate as a dense matrix.
    basis = transpile(bound, basis_gates=["h", "rx", "rz", "cx"], optimization_level=1)
    sv = Statevector(basis)
    ops = basis.count_ops()
    return sv.probabilities(), {"qubits": n, "depth": basis.depth(), "cx": int(ops.get("cx", 0)),
                                "gates": int(sum(ops.values())), "pauli_terms": n_terms}


def run_qaoa(q: Qubo, n: int, p_max: int = 3, seed: int = 0, shots: int = 1024, costs=None, cmin=None, cmax=None):
    """Run QAOA for depths 1..p_max. Returns one result dict per depth."""
    if n > MAX_QUBITS:
        raise ValueError(f"QAOA state-vector simulation is limited to {MAX_QUBITS} qubits")
    if costs is None:
        costs = cost_vector(q, n)
        cmin, cmax = float(costs.min()), float(costs.max())
    scale = max(cmax - cmin, 1e-9)
    diag = (costs - cmin) / scale                               # normalised cost in [0, 1]
    h, J, _ = to_ising(q, n)
    rng = np.random.default_rng(seed)
    out, prev = [], None
    for p in range(1, p_max + 1):
        t0 = time.perf_counter()
        params, e_norm, evals = optimise_angles(diag, n, p, seed, prev)
        prev = params
        probs, info = qiskit_run(h, J, n, scale, params[:p], params[p:])
        samples = rng.choice(2 ** n, size=shots, p=probs / probs.sum())
        k = int(samples[np.argmin(costs[samples])])              # best of the sampled bit-strings
        x = [(k >> i) & 1 for i in range(n)]
        e_qiskit = float(probs @ diag)
        optimal = costs <= cmin + 1e-9
        out.append({"name": f"QAOA p={p}", "kind": "quantum", "cost": cost_of(q, x), "phases": x,
                    "ms": round((time.perf_counter() - t0) * 1000, 1), "p": p,
                    "expectation_ratio": round(1 - e_norm, 4),            # 1 = every shot optimal
                    "p_optimal": round(float(probs[optimal].sum()), 4),     # probability of measuring an optimum
                    "enrichment": round(float(probs[optimal].sum()) * 2 ** n / int(optimal.sum()), 1),  # x better than uniform guessing
                    "evals": evals, "shots": shots, "gamma": [round(v, 4) for v in params[:p]],
                    "beta": [round(v, 4) for v in params[p:]], "circuit": info,
                    "qiskit_matches_numpy": bool(abs(e_qiskit - e_norm) < 1e-6)})
    return out
