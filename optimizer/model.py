"""Traffic-signal scheduling as a QUBO / Ising problem.

Each junction i chooses ONE binary decision for the next signal cycle:
    x_i = 1  ->  north-south (NS) green, east-west (EW) red
    x_i = 0  ->  east-west green, north-south red
The cost (in vehicle-delay units, lower is better) adds up four things:
  1. Queue delay      : the red approach waits.   q_ew*x + q_ns*(1-x)
  2. Green wave       : two neighbouring junctions on the same road both green for that road saves
                        `lam` (progressing platoons do not stop):  -lam*(1-x_i)(1-x_j) on EW roads, -lam*x_i*x_j on NS roads
  3. Switching loss   : changing the current phase wastes start-up/clearance time:  mu*[x_i != current_i]
  4. Emergency priority: an ambulance approaching junction i on the NS (or EW) approach adds a large
                        penalty P if that approach would be red.
All four are linear or pairwise in x, so the problem is exactly a QUBO, and therefore an Ising Hamiltonian that
QAOA can minimise.
"""
from __future__ import annotations

import json
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

WORLD = json.loads((Path(__file__).resolve().parent.parent / "app" / "data" / "junctions.json").read_text("utf-8"))


@dataclass
class Instance:
    codes: list[str]
    edges: list[tuple[int, int, str]]          # (i, j, 'h' | 'v')
    q_ns: np.ndarray
    q_ew: np.ndarray
    current: np.ndarray                         # current phase per junction (0/1)
    ev: list[tuple[int, int, float]]            # (junction index, needed phase 0/1, urgency 1..3)
    kappa: float = 1.4                          # green-wave strength
    mu: float = 3.0                             # switching loss
    ev_penalty: float = 0.0
    lam: dict = field(default_factory=dict)
    n: int = 0

    def __post_init__(self):
        self.n = len(self.codes)
        peak = float(max(self.q_ns.max(), self.q_ew.max(), 1))
        self.ev_penalty = 4.0 * peak
        self.lam = {(i, j): self.kappa * float(min(self.q_ew[i], self.q_ew[j]) if o == "h" else min(self.q_ns[i], self.q_ns[j]))
                    for i, j, o in self.edges}


def build_instance(n: int, seed: int = 0, n_ev: int = 1, start: str = "J7", queue_obs: dict | None = None) -> Instance:
    """Pick a connected block of n junctions of the Mysuru network (a synthetic grid city beyond its 20 junctions)
    and generate rush-hour queues.
    queue_obs {code: vehicles} (e.g. from the real camera counter) overrides the NS queue of that junction."""
    rng = np.random.default_rng(seed)
    pos = {j["code"]: (j["x"], j["y"]) for j in WORLD["junctions"]}
    adj: dict[str, list[str]] = {c: [] for c in pos}
    for r in WORLD["roads"]:
        adj[r["from"]].append(r["to"])
        adj[r["to"]].append(r["from"])
    order, seen, dq = [], {start}, deque([start])
    while dq and len(order) < n:
        c = dq.popleft()
        order.append(c)
        for nb in sorted(adj[c]):
            if nb not in seen:
                seen.add(nb)
                dq.append(nb)
    if len(order) < n:                                   # larger than the Mysuru model: synthetic grid city
        cols = int(np.ceil(np.sqrt(n)))
        order = [f"S{k + 1}" for k in range(n)]
        edges = [(k, k + 1, "h") for k in range(n) if (k + 1) % cols and k + 1 < n]
        edges += [(k, k + cols, "v") for k in range(n) if k + cols < n]
    else:
        idx = {c: k for k, c in enumerate(order)}
        edges = []
        for r in WORLD["roads"]:
            a, b = r["from"], r["to"]
            if a in idx and b in idx:
                (xa, ya), (xb, yb) = pos[a], pos[b]
                edges.append((idx[a], idx[b], "h" if abs(xa - xb) >= abs(ya - yb) else "v"))
    base = rng.integers(8, 22, n)                                    # rush hour: similar demand on both approaches,
    skew = rng.integers(-6, 7, n)                                    # slightly favouring one, so neighbours must trade off
    q_ns = np.clip(base + skew, 2, None).astype(float)
    q_ew = np.clip(base - skew, 2, None).astype(float)
    for c, q in (queue_obs or {}).items():
        if c in idx:
            q_ns[idx[c]] = float(q)
    current = rng.integers(0, 2, n)
    ev = []
    for k in rng.choice(n, size=min(n_ev, n), replace=False) if n_ev else []:
        ev.append((int(k), int(rng.integers(0, 2)), float(rng.choice([1, 2, 3], p=[.3, .4, .3]))))
    return Instance(order, edges, q_ns, q_ew, current, ev)


# ---------------------------------------------------------------- QUBO
@dataclass
class Qubo:
    a: np.ndarray                  # linear coefficients
    b: dict                        # {(i, j): coeff} for x_i * x_j, i < j
    c0: float


def to_qubo(inst: Instance) -> Qubo:
    n = inst.n
    a, b, c0 = np.zeros(n), {}, 0.0
    for i in range(n):
        c0 += inst.q_ns[i]
        a[i] += inst.q_ew[i] - inst.q_ns[i]
        if inst.current[i] == 0:
            a[i] += inst.mu
        else:
            c0 += inst.mu
            a[i] -= inst.mu
    for i, j, o in inst.edges:
        lam = inst.lam[(i, j)]
        key = (min(i, j), max(i, j))
        if o == "h":
            c0 -= lam
            a[i] += lam
            a[j] += lam
            b[key] = b.get(key, 0.0) - lam
        else:
            b[key] = b.get(key, 0.0) - lam
    for i, need, urg in inst.ev:
        pen = inst.ev_penalty * urg
        if need == 1:
            c0 += pen
            a[i] -= pen
        else:
            a[i] += pen
    return Qubo(a, b, c0)


def cost_vector(q: Qubo, n: int) -> np.ndarray:
    """Cost of all 2^n assignments. Index bit i = x_i (qubit i, little-endian)."""
    idx = np.arange(2 ** n, dtype=np.int64)
    def bits(i):
        return ((idx >> i) & 1).astype(np.float64)

    c = np.full(2 ** n, q.c0)
    for i in range(n):
        c += q.a[i] * bits(i)
    for (i, j), v in q.b.items():
        c += v * bits(i) * bits(j)
    return c


def cost_batch(q: Qubo, X: np.ndarray) -> np.ndarray:
    """Cost of many assignments at once; X has shape (samples, n) of 0/1."""
    c = q.c0 + X @ q.a
    for (i, j), v in q.b.items():
        c = c + v * X[:, i] * X[:, j]
    return c


def cost_of(q: Qubo, x) -> float:
    x = np.asarray(x, dtype=float)
    return float(q.c0 + q.a @ x + sum(v * x[i] * x[j] for (i, j), v in q.b.items()))


def to_ising(q: Qubo, n: int):
    """x = (1 - z)/2.  Returns (h, J, const) with C = const + sum h_i z_i + sum J_ij z_i z_j."""
    h = -q.a / 2
    J = {}
    const = q.c0 + q.a.sum() / 2
    for (i, j), v in q.b.items():
        h[i] -= v / 4
        h[j] -= v / 4
        J[(i, j)] = v / 4
        const += v / 4
    return h, J, const


def ev_served(inst: Instance, x) -> bool:
    return all(int(x[i]) == need for i, need, _ in inst.ev)
