"""Run the tuned QAOA circuit on a noisy simulated chip or on a REAL IBM quantum computer, and compare.

  python -m optimizer.hardware --backend fake                     # noise-model simulation of an IBM chip (no account)
  python -m optimizer.hardware --backend ibm                      # real hardware (needs a free IBM Quantum account)
  python -m optimizer.hardware --backend ibm --no-wait            # submit, print the job id, come back later
  python -m optimizer.hardware --backend ibm --job-id <id>        # fetch and evaluate a finished job

Credentials are never taken on the command line: set the environment variable IBM_QUANTUM_TOKEN (and, if your account
has several instances, IBM_QUANTUM_INSTANCE), or save an account once with QiskitRuntimeService.save_account().
The QAOA angles are tuned on the ideal simulator first, so the chip only has to execute the circuit and be measured.
Every result file says whether it came from a real device or from a noise-model simulation.
"""
from __future__ import annotations

import argparse
import json
import os
import time
import warnings
from pathlib import Path

import numpy as np

from . import classical
from .model import build_instance, cost_vector, to_ising, to_qubo
from .qaoa import build_circuit, optimise_angles, qiskit_run

warnings.filterwarnings("ignore")
OUT = Path(__file__).resolve().parent.parent / "docs" / "hardware"


def tune(n: int, p: int, seed: int, n_ev: int = 1) -> dict:
    """Ideal-simulator part: instance, exact optimum, tuned angles and the ideal output distribution."""
    inst = build_instance(n, seed, n_ev)
    q = to_qubo(inst)
    costs = cost_vector(q, n)
    cmin, cmax = float(costs.min()), float(costs.max())
    scale = max(cmax - cmin, 1e-9)
    diag = (costs - cmin) / scale
    params, e_norm, _ = optimise_angles(diag, n, p, seed)
    h, J, _ = to_ising(q, n)
    ideal, info = qiskit_run(h, J, n, scale, params[:p], params[p:])
    return {"inst": inst, "q": q, "costs": costs, "cmin": cmin, "cmax": cmax, "scale": scale, "diag": diag,
            "gammas": params[:p], "betas": params[p:], "h": h, "J": J, "ideal": ideal, "ideal_info": info,
            "n": n, "p": p, "seed": seed}


def counts_to_probs(counts: dict, n: int) -> np.ndarray:
    meas = np.zeros(2 ** n)
    for bits, c in counts.items():
        meas[int(bits.replace(" ", ""), 2)] += c                 # bit i of the index = qubit i = junction i
    return meas / meas.sum()


def calibration_circuits(n: int):
    """Two readout-calibration circuits: prepare |0...0> and |1...1>, then measure."""
    from qiskit import QuantumCircuit
    c0 = QuantumCircuit(n)
    c0.measure_all()
    c1 = QuantumCircuit(n)
    c1.x(range(n))
    c1.measure_all()
    return c0, c1


def assignment_matrices(counts0: dict, counts1: dict, n: int) -> list:
    """Per-qubit readout confusion matrices A_i (rows = measured, columns = prepared) from the two calibration runs."""
    def marginal(counts, i, bit):
        tot = sum(counts.values())
        return sum(c for b, c in counts.items() if int(b.replace(" ", "")[::-1][i]) == bit) / tot
    out = []
    for i in range(n):
        a = float(np.clip(marginal(counts0, i, 0), 0.5, 1.0))     # P(read 0 | prepared 0)
        b = float(np.clip(marginal(counts1, i, 1), 0.5, 1.0))     # P(read 1 | prepared 1)
        out.append(np.array([[a, 1 - b], [1 - a, b]]))
    return out


def mitigate_readout(meas: np.ndarray, mats: list) -> np.ndarray:
    """Undo independent per-qubit readout errors (tensored mitigation): apply the inverse of every A_i, then clip and renormalise."""
    n = len(mats)
    t = meas.reshape([2] * n)
    for i, a in enumerate(mats):
        t = np.moveaxis(np.tensordot(np.linalg.inv(a), t, axes=([1], [n - 1 - i])), 0, n - 1 - i)
    out = np.clip(t.reshape(-1), 0, None)
    return out / out.sum()


def evaluate(counts: dict, t: dict) -> dict:
    return evaluate_dist(counts_to_probs(counts, t["n"]), t, sum(counts.values()))


def evaluate_dist(meas: np.ndarray, t: dict, shots: int) -> dict:
    """Turn a measured distribution into the metrics we care about, next to the ideal simulation and random guessing."""
    costs, diag, ideal = t["costs"], t["diag"], t["ideal"]
    optimal = costs <= t["cmin"] + 1e-9
    sampled = np.flatnonzero(meas)
    best = int(sampled[np.argmin(costs[sampled])])
    ideal_n = ideal / ideal.sum()
    return {"shots": shots,
            "best_sampled_cost": float(costs[best]), "exact_optimum": t["cmin"],
            "found_optimum": bool(optimal[best]),
            "p_optimum": float(meas[optimal].sum()), "p_optimum_ideal": float(ideal_n[optimal].sum()),
            "p_optimum_random": float(optimal.mean()),
            "expected_quality": float(1 - meas @ diag), "expected_quality_ideal": float(1 - ideal_n @ diag),
            "expected_quality_random": float(1 - diag.mean()),
            "hellinger_fidelity": float(np.sum(np.sqrt(meas * ideal_n)) ** 2),
            "total_variation_distance": float(0.5 * np.abs(meas - ideal_n).sum())}


def run_fake(t: dict, shots: int, backend_name: str = "FakeSherbrooke", mitigate: bool = False):
    from qiskit.transpiler.preset_passmanagers import generate_preset_pass_manager
    from qiskit_aer import AerSimulator
    from qiskit_ibm_runtime import fake_provider

    fake = getattr(fake_provider, backend_name)()
    sim = AerSimulator.from_backend(fake)                          # same noise model as the real chip's calibration
    circ, _ = build_circuit(t["h"], t["J"], t["n"], t["scale"], t["gammas"], t["betas"])
    circ.measure_all()
    isa = generate_preset_pass_manager(optimization_level=3, backend=fake, seed_transpiler=t["seed"]).run(circ)
    t0 = time.time()
    counts = sim.run(isa, shots=shots).result().get_counts()
    cal = None
    if mitigate:
        layout = isa.layout.final_index_layout()                  # the physical qubits the junctions ended up on
        pm = generate_preset_pass_manager(optimization_level=0, backend=fake, initial_layout=layout)
        c0, c1 = (pm.run(c) for c in calibration_circuits(t["n"]))
        cal = (sim.run(c0, shots=shots).result().get_counts(), sim.run(c1, shots=shots).result().get_counts())
    return counts, isa, {"kind": "noise-model simulation (NOT real hardware)", "backend": fake.name, "seconds": round(time.time() - t0, 2)}, cal


def _service():
    from qiskit_ibm_runtime import QiskitRuntimeService
    token = os.environ.get("IBM_QUANTUM_TOKEN")
    kw = {"channel": "ibm_quantum_platform"}
    if os.environ.get("IBM_QUANTUM_INSTANCE"):
        kw["instance"] = os.environ["IBM_QUANTUM_INSTANCE"]
    if token:
        return QiskitRuntimeService(token=token, **kw)
    try:
        return QiskitRuntimeService(**kw)                           # a previously saved account
    except Exception as e:
        raise SystemExit("No IBM Quantum credentials found. Create a free account at quantum.cloud.ibm.com, then set the "
                         f"environment variable IBM_QUANTUM_TOKEN to your API key.\n({type(e).__name__}: {e})") from e


def run_ibm(t: dict, shots: int, wait: bool = True, job_id: str | None = None, backend_name: str | None = None,
            mitigate: bool = False, dd: bool = False, twirl: bool = False):
    from qiskit.transpiler.preset_passmanagers import generate_preset_pass_manager
    from qiskit_ibm_runtime import SamplerV2

    service = _service()
    if job_id:
        job = service.job(job_id)
        backend_name = job.backend().name
        isa, submitted = None, None
    else:
        backend = service.backend(backend_name) if backend_name else service.least_busy(operational=True, simulator=False, min_num_qubits=t["n"])
        backend_name = backend.name
        circ, _ = build_circuit(t["h"], t["J"], t["n"], t["scale"], t["gammas"], t["betas"])
        circ.measure_all()
        isa = generate_preset_pass_manager(optimization_level=3, backend=backend, seed_transpiler=t["seed"]).run(circ)
        pubs = [isa]
        if mitigate:
            layout = isa.layout.final_index_layout()
            pm = generate_preset_pass_manager(optimization_level=0, backend=backend, initial_layout=layout)
            pubs += [pm.run(c) for c in calibration_circuits(t["n"])]
        sampler = SamplerV2(mode=backend)
        if dd:
            sampler.options.dynamical_decoupling.enable = True       # idle qubits get echo pulses that cancel slow dephasing
            sampler.options.dynamical_decoupling.sequence_type = "XpXm"
        if twirl:
            sampler.options.twirling.enable_gates = True             # Pauli twirling turns coherent gate errors into noise
            sampler.options.twirling.enable_measure = True
        job = sampler.run(pubs, shots=shots)
        print(f"submitted job {job.job_id()} to {backend_name}; fetch later with --job-id {job.job_id()}")
        if not wait:
            return None, isa, {"job_id": job.job_id(), "backend": backend_name}, None
        submitted = time.time()
    res = job.result()
    counts = res[0].data.meas.get_counts()
    cal = (res[1].data.meas.get_counts(), res[2].data.meas.get_counts()) if len(res) == 3 else None
    meta = {"kind": "REAL quantum hardware", "backend": backend_name, "job_id": job.job_id(),
            "seconds_total": round(time.time() - submitted, 1) if submitted else None}
    try:
        meta["quantum_seconds_billed"] = job.metrics().get("usage", {}).get("quantum_seconds")
    except Exception:
        pass
    return counts, isa, meta, cal


def circuit_stats(isa) -> dict:
    if isa is None:
        return {}
    ops = isa.count_ops()
    two_q = sum(v for k, v in ops.items() if k in ("cx", "ecr", "cz", "rzz"))
    return {"depth": isa.depth(), "two_qubit_gates": int(two_q), "total_gates": int(sum(ops.values())), "gate_counts": {k: int(v) for k, v in ops.items()}}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--backend", choices=["fake", "ibm"], default="fake")
    ap.add_argument("--junctions", type=int, default=5, help="qubits = junctions (4-6 recommended on real hardware)")
    ap.add_argument("--p", type=int, default=2, help="QAOA layers; more layers = deeper circuit = more noise")
    ap.add_argument("--shots", type=int, default=2000)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--device", help="specific IBM device name (default: least busy), or a Fake* class for --backend fake")
    ap.add_argument("--mitigate", action="store_true", help="measure readout errors with 2 extra circuits and correct the counts")
    ap.add_argument("--dd", action="store_true", help="IBM only: dynamical decoupling on idle qubits")
    ap.add_argument("--twirl", action="store_true", help="IBM only: Pauli twirling of gates and measurements")
    ap.add_argument("--no-wait", action="store_true", help="submit to IBM and exit; fetch later with --job-id")
    ap.add_argument("--job-id", help="evaluate an already finished IBM job (use the same --junctions/--p/--seed)")
    a = ap.parse_args()
    if a.junctions > 8:
        raise SystemExit("keep --junctions <= 8: deeper circuits are dominated by noise on today's chips")
    print(f"Tuning QAOA (p={a.p}) for {a.junctions} junctions on the ideal simulator ...")
    t = tune(a.junctions, a.p, a.seed)
    if a.backend == "fake":
        counts, isa, meta, cal = run_fake(t, a.shots, a.device or "FakeSherbrooke", a.mitigate)
    else:
        counts, isa, meta, cal = run_ibm(t, a.shots, wait=not a.no_wait, job_id=a.job_id, backend_name=a.device,
                                         mitigate=a.mitigate, dd=a.dd, twirl=a.twirl)
        if counts is None:
            return
        meta["error_suppression"] = {"readout_mitigation": a.mitigate, "dynamical_decoupling": a.dd, "twirling": a.twirl}
    m = evaluate(counts, t)
    m_mit = None
    if cal is not None:
        mats = assignment_matrices(cal[0], cal[1], a.junctions)
        m_mit = evaluate_dist(mitigate_readout(counts_to_probs(counts, a.junctions), mats), t, a.shots)
        meta["readout_error_per_qubit"] = [round(float(1 - (x[0, 0] + x[1, 1]) / 2), 4) for x in mats]
    sa = classical.simulated_annealing(t["q"], a.junctions, a.seed)
    report = {"meta": {**meta, "junctions": a.junctions, "p": a.p, "seed": a.seed, "shots": a.shots,
                       "created": time.strftime("%Y-%m-%d %H:%M:%S")},
              "ideal_circuit": t["ideal_info"], "hardware_circuit": circuit_stats(isa), "metrics": m, "metrics_readout_mitigated": m_mit,
              "classical_simulated_annealing_cost": sa["cost"]}
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{'ibm' if a.backend == 'ibm' else 'fake'}-{meta['backend']}-{time.strftime('%Y%m%d-%H%M%S')}.json"
    path.write_text(json.dumps(report, indent=2))
    print(f"\n{meta['kind']} on {meta['backend']}  ({a.junctions} qubits, p={a.p}, {a.shots} shots)")
    hc = report["hardware_circuit"]
    if hc:
        print(f"  transpiled circuit: depth {hc['depth']}, {hc['two_qubit_gates']} two-qubit gates (ideal circuit: depth {t['ideal_info']['depth']}, {t['ideal_info']['cx']} CNOT)")
    print(f"  P(measure optimum)   random {m['p_optimum_random']:.3f} | ideal simulator {m['p_optimum_ideal']:.3f} | this run {m['p_optimum']:.3f}")
    print(f"  expected quality     random {m['expected_quality_random']:.3f} | ideal simulator {m['expected_quality_ideal']:.3f} | this run {m['expected_quality']:.3f}")
    print(f"  Hellinger fidelity to ideal output: {m['hellinger_fidelity']:.3f}   total variation distance: {m['total_variation_distance']:.3f}")
    print(f"  best sampled cost {m['best_sampled_cost']:.2f} vs exact optimum {m['exact_optimum']:.2f} -> {'optimum found' if m['found_optimum'] else 'optimum NOT found'}")
    if m_mit:
        print(f"  readout error per qubit: {meta['readout_error_per_qubit']}")
        print(f"  after readout mitigation: P(optimum) {m_mit['p_optimum']:.3f} (raw {m['p_optimum']:.3f}), fidelity {m_mit['hellinger_fidelity']:.3f} "
              f"(raw {m['hellinger_fidelity']:.3f}), TV distance {m_mit['total_variation_distance']:.3f} (raw {m['total_variation_distance']:.3f})")
    print(f"  saved: {path}")


if __name__ == "__main__":
    main()
