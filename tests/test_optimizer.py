"""Quantum-assisted signal optimisation: model correctness, QAOA vs Qiskit, baselines, API."""
import time
import warnings

import numpy as np
import pytest

warnings.filterwarnings("ignore")

from optimizer import classical  # noqa: E402
from optimizer.model import build_instance, cost_of, cost_vector, ev_served, to_ising, to_qubo  # noqa: E402
from optimizer.qaoa import numpy_state, qiskit_run, run_qaoa  # noqa: E402
from optimizer.runner import run_all  # noqa: E402


def test_qubo_cost_vector_and_ising_energy_agree():
    inst = build_instance(7, seed=3, n_ev=2)
    q = to_qubo(inst)
    c = cost_vector(q, 7)
    h, J, const = to_ising(q, 7)
    for k in (0, 1, 37, 101, 127):
        x = [(k >> i) & 1 for i in range(7)]
        z = np.array([1 - 2 * v for v in x])
        energy = const + h @ z + sum(v * z[i] * z[j] for (i, j), v in J.items())
        assert abs(energy - c[k]) < 1e-9 and abs(cost_of(q, x) - c[k]) < 1e-9


def test_numpy_simulator_matches_qiskit_circuit():
    n, p = 6, 2
    q = to_qubo(build_instance(n, seed=5, n_ev=1))
    c = cost_vector(q, n)
    scale = c.max() - c.min()
    diag = (c - c.min()) / scale
    h, J, _ = to_ising(q, n)
    rng = np.random.default_rng(0)
    for _ in range(3):
        g, b = rng.uniform(0, 2, p), rng.uniform(0, 1, p)
        probs_np = np.abs(numpy_state(diag, n, g, b)) ** 2
        probs_qk, info = qiskit_run(h, J, n, scale, g, b)
        assert np.allclose(probs_np, probs_qk, atol=1e-9)
    assert info["qubits"] == n and info["cx"] > 0


def test_no_method_beats_the_exact_optimum_and_sa_finds_it():
    for seed in range(4):
        inst = build_instance(8, seed, n_ev=1)
        r = run_all(inst, p_max=1, seed=seed)
        opt = r["optimum"]
        assert all(m["cost"] >= opt - 1e-6 for m in r["methods"])
        sa = next(m for m in r["methods"] if m["name"] == "Simulated annealing")
        fixed = next(m for m in r["methods"] if m["name"].startswith("Fixed"))
        assert sa["cost"] <= opt + 1e-6 and fixed["ratio"] < 1


def test_ambulance_priority_is_served_by_optimised_solutions():
    inst = build_instance(8, seed=2, n_ev=2)
    r = run_all(inst, p_max=1, seed=2)
    for m in r["methods"]:
        if not m["name"].startswith("Fixed"):
            assert m["ev_served"], m["name"]
    assert ev_served(inst, r["methods"][0]["phases"])


def test_qaoa_concentrates_probability_on_good_solutions():
    q = to_qubo(build_instance(8, seed=1, n_ev=1))
    res = run_qaoa(q, 8, p_max=2, seed=1)
    assert all(r["qiskit_matches_numpy"] for r in res)
    assert res[-1]["enrichment"] > 2                      # far better than guessing a uniformly random bit-string
    assert res[-1]["expectation_ratio"] >= res[0]["expectation_ratio"] - 0.02
    assert res[-1]["circuit"]["depth"] > res[0]["circuit"]["depth"]


def test_classical_solvers_scale_to_a_hundred_junctions():
    inst = build_instance(100, seed=0, n_ev=3)
    q = to_qubo(inst)
    t = time.perf_counter()
    sa = classical.simulated_annealing(q, 100, seed=0)
    ls = classical.greedy_local_search(q, 100)
    gr = classical.greedy(q, 100)
    assert time.perf_counter() - t < 15
    assert sa["cost"] <= ls["cost"] + 1e-6 <= gr["cost"] + 1e-6
    r = run_all(inst, qaoa=True)                          # QAOA is skipped above 16 qubits, exact solver above 20
    assert not r["qaoa_run"] and not r["exact"] and r["optimum"] is None


# ------------------------------------------------------------------ API
def test_optimizer_api_roles_validation_audit_and_history(client, users):
    body = {"junctions": 6, "ambulances": 1, "p": 2, "seed": 4}
    assert client.post("/api/optimizer/run", json=body).status_code == 401
    assert client.post("/api/optimizer/run", json=body, headers=users["viewer"]).status_code == 403
    r = client.post("/api/optimizer/run", json=body, headers=users["operator"])
    assert r.status_code == 200, r.text
    res = r.json()
    names = [m["name"] for m in res["methods"]]
    assert "QAOA p=2" in names and "Brute force (exact)" in names and res["qaoa_run"] and res["optimum"] is not None
    assert client.post("/api/optimizer/run", json={**body, "junctions": 101}, headers=users["operator"]).status_code == 422
    big = client.post("/api/optimizer/run", json={"junctions": 30, "ambulances": 2, "p": 1}, headers=users["operator"]).json()
    assert big["qaoa_run"] is False and big["exact"] is False
    runs = client.get("/api/optimizer/runs", headers=users["viewer"]).json()
    assert runs[0]["junctions"] == 30 and any(x["id"] == res["id"] for x in runs)
    assert client.get(f"/api/optimizer/runs/{res['id']}", headers=users["viewer"]).json()["methods"]
    assert client.get("/api/optimizer/runs/999999", headers=users["viewer"]).status_code == 404
    assert client.get("/api/audit?action=optimizer_run", headers=users["admin"]).json()
    assert "emo_optimizer_runs_total" in client.get("/metrics").text


def test_optimizer_uses_live_camera_queue(client, users):
    client.post("/api/sensors/queue", headers=users["sensor"], json={"junction": "J7", "queue": 29, "confidence": 0.9})
    r = client.post("/api/optimizer/run", headers=users["operator"],
                    json={"junctions": 5, "ambulances": 0, "p": 1, "seed": 2, "use_live_queues": True}).json()
    assert "J7" in r["live_queues_used"]
    assert r["instance"]["q_ns"][r["instance"]["codes"].index("J7")] == 29


# ------------------------------------------------------------------ QAOA variants (CVaR, warm start)
def test_cvar_objective_properties():
    from optimizer.variants import cvar
    diag = np.array([0.0, 0.2, 0.5, 1.0])
    probs = np.array([0.1, 0.4, 0.3, 0.2])
    order = np.argsort(diag)
    assert cvar(probs, order, diag, 1.0) == pytest.approx(probs @ diag)          # alpha = 1 is the ordinary mean
    assert cvar(probs, order, diag, 0.1) == pytest.approx(0.0)                   # best 10% of the mass is the cost-0 state
    assert cvar(probs, order, diag, 0.5) == pytest.approx((0.1 * 0 + 0.4 * 0.2) / 0.5)
    assert cvar(probs, order, diag, 0.25) <= cvar(probs, order, diag, 0.75)


def test_warm_start_numpy_matches_qiskit_and_starts_near_classical_solution():
    from optimizer.variants import build_warm_circuit, qiskit_probs, warm_angles, warm_state
    n = 6
    q = to_qubo(build_instance(n, seed=5, n_ev=1))
    c = cost_vector(q, n)
    scale = c.max() - c.min()
    diag = (c - c.min()) / scale
    h, J, _ = to_ising(q, n)
    x_star = np.array([1, 0, 1, 1, 0, 0], dtype=float)
    theta = warm_angles(x_star)
    g, b = np.array([0.4, 0.9]), np.array([0.3, 0.2])
    circ, _ = build_warm_circuit(h, J, n, scale, g, b, theta)
    probs_qk, _ = qiskit_probs(circ)
    probs_np = np.abs(warm_state(diag, n, g, b, theta)) ** 2
    assert np.allclose(probs_qk, probs_np, atol=1e-9) and probs_np.sum() == pytest.approx(1)
    start = np.abs(warm_state(diag, n, [0.0], [0.0], theta)) ** 2                # zero angles: the warm-start state itself
    k = sum(int(v) << i for i, v in enumerate(x_star))
    assert start[k] == np.max(start)                                              # most likely bit-string = the classical one


def test_variants_beat_plain_qaoa_on_probability_of_the_optimum():
    inst = build_instance(8, seed=0, n_ev=1)
    r = run_all(inst, p_max=2, seed=0, variants=True)
    by = {m["name"]: m for m in r["methods"]}
    assert {"QAOA p=2", "QAOA-CVaR p=2", "Warm-start QAOA p=2"} <= set(by)
    assert by["QAOA-CVaR p=2"]["p_optimal"] > by["QAOA p=2"]["p_optimal"]
    assert by["Warm-start QAOA p=2"]["p_optimal"] > by["QAOA p=2"]["p_optimal"]
    assert all(m["cost"] >= r["optimum"] - 1e-6 for m in r["methods"])
    assert by["Warm-start QAOA p=2"]["circuit"]["qubits"] == 8


def test_optimizer_api_can_include_variants(client, users):
    r = client.post("/api/optimizer/run", headers=users["operator"],
                    json={"junctions": 6, "ambulances": 1, "p": 1, "seed": 3, "variants": True})
    assert r.status_code == 200, r.text
    names = [m["name"] for m in r.json()["methods"]]
    assert "QAOA-CVaR p=2" in names and "Warm-start QAOA p=2" in names
    plain = client.post("/api/optimizer/run", headers=users["operator"], json={"junctions": 6, "p": 1, "seed": 3}).json()
    assert not any("CVaR" in m["name"] for m in plain["methods"])
