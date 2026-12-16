"""Hardware path: metrics maths, the noise-model simulation end to end, and credential handling."""
import numpy as np
import pytest

pytest.importorskip("qiskit_aer")
pytest.importorskip("qiskit_ibm_runtime")

from optimizer import hardware  # noqa: E402


@pytest.fixture(scope="module")
def tuned():
    return hardware.tune(4, 1, seed=2)


def test_perfect_counts_give_perfect_fidelity(tuned):
    n, shots = tuned["n"], 10_000
    counts = {format(i, f"0{n}b"): int(round(p * shots)) for i, p in enumerate(tuned["ideal"]) if p * shots >= 1}
    m = hardware.evaluate(counts, tuned)
    assert m["hellinger_fidelity"] > 0.999 and m["total_variation_distance"] < 0.01
    assert abs(m["p_optimum"] - m["p_optimum_ideal"]) < 0.01


def test_uniform_counts_look_like_random_guessing(tuned):
    n = tuned["n"]
    counts = {format(i, f"0{n}b"): 1000 for i in range(2 ** n)}
    m = hardware.evaluate(counts, tuned)
    assert abs(m["expected_quality"] - m["expected_quality_random"]) < 1e-9
    assert abs(m["p_optimum"] - m["p_optimum_random"]) < 1e-9
    assert m["hellinger_fidelity"] < 0.95                      # clearly different from the tuned QAOA output


def test_bit_order_matches_junction_index(tuned):
    n = tuned["n"]
    k = int(np.argmin(tuned["costs"]))                         # the optimal assignment as an integer
    m = hardware.evaluate({format(k, f"0{n}b"): 100}, tuned)   # Qiskit prints qubit 0 as the right-most bit
    assert m["found_optimum"] and m["best_sampled_cost"] == pytest.approx(tuned["cmin"])


def test_noisy_chip_simulation_end_to_end(tuned):
    counts, isa, meta, _ = hardware.run_fake(tuned, 1000)
    assert "NOT real hardware" in meta["kind"] and sum(counts.values()) == 1000
    stats = hardware.circuit_stats(isa)
    assert stats["two_qubit_gates"] > 0 and stats["depth"] > tuned["ideal_info"]["depth"]     # routing + native gates add depth
    m = hardware.evaluate(counts, tuned)
    assert 0.8 < m["hellinger_fidelity"] <= 1 and m["expected_quality"] > m["expected_quality_random"]


def test_missing_credentials_give_a_clear_message(monkeypatch, tmp_path):
    monkeypatch.delenv("IBM_QUANTUM_TOKEN", raising=False)
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    with pytest.raises(SystemExit, match="IBM_QUANTUM_TOKEN"):
        hardware._service()


# ------------------------------------------------------------------ readout-error mitigation
def _confusion(n, rates):
    return [np.array([[1 - e0, e1], [e0, 1 - e1]]) for e0, e1 in rates[:n]]


def _apply(dist, mats):
    n = len(mats)
    t = dist.reshape([2] * n)
    for i, a in enumerate(mats):
        t = np.moveaxis(np.tensordot(a, t, axes=([1], [n - 1 - i])), 0, n - 1 - i)
    return t.reshape(-1)


def test_readout_mitigation_inverts_known_errors_exactly(tuned):
    n = tuned["n"]
    mats = _confusion(n, [(0.01, 0.03), (0.02, 0.05), (0.03, 0.02), (0.015, 0.04)])
    noisy = _apply(tuned["ideal"], mats)
    assert not np.allclose(noisy, tuned["ideal"], atol=1e-3)                  # the errors are visible ...
    assert np.allclose(hardware.mitigate_readout(noisy, mats), tuned["ideal"], atol=1e-9)    # ... and fully removed


def test_assignment_matrices_estimated_from_calibration_counts():
    n = 2
    counts0 = {"00": 970, "01": 20, "10": 10}          # prepared |00>: qubit 0 is the right-most bit
    counts1 = {"11": 940, "10": 40, "01": 20}          # prepared |11>
    a = hardware.assignment_matrices(counts0, counts1, n)
    assert a[0][0, 0] == pytest.approx(0.98) and a[1][0, 0] == pytest.approx(0.99)
    assert a[0][1, 1] == pytest.approx(0.96) and a[1][1, 1] == pytest.approx(0.98)
    assert np.allclose(a[0].sum(axis=0), 1)            # columns are probabilities


def test_mitigation_on_noisy_chip_simulation_moves_distribution_closer_to_ideal(tuned):
    counts, isa, meta, cal = hardware.run_fake(tuned, 6000, mitigate=True)
    assert cal is not None and sum(cal[0].values()) == 6000
    mats = hardware.assignment_matrices(cal[0], cal[1], tuned["n"])
    assert all(0 < 1 - (m[0, 0] + m[1, 1]) / 2 < 0.2 for m in mats)               # plausible readout error rates
    raw = hardware.evaluate(counts, tuned)
    mit = hardware.evaluate_dist(hardware.mitigate_readout(hardware.counts_to_probs(counts, tuned["n"]), mats), tuned, 6000)
    assert mit["total_variation_distance"] <= raw["total_variation_distance"] + 0.01
    assert mit["hellinger_fidelity"] >= raw["hellinger_fidelity"] - 0.01


def test_ibm_sampler_options_exist_for_dd_and_twirling():
    from qiskit_ibm_runtime import SamplerV2
    from qiskit_ibm_runtime.fake_provider import FakeSherbrooke
    s = SamplerV2(mode=FakeSherbrooke())
    s.options.dynamical_decoupling.enable = True
    s.options.dynamical_decoupling.sequence_type = "XpXm"
    s.options.twirling.enable_gates = True
    s.options.twirling.enable_measure = True
    assert s.options.dynamical_decoupling.enable and s.options.twirling.enable_gates
