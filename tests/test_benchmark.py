"""The statistical benchmark pipeline, the simulation-cost study and the hardware summary tool."""
import json

import numpy as np
import pytest

from optimizer import benchmark, hardware_report, scaling


def test_benchmark_pipeline_produces_tables_with_intervals_and_charts(tmp_path):
    raw = tmp_path / "raw.jsonl"
    done = benchmark.collect([4, 5], 3, 3, raw)
    assert len(done) == 6 and len(raw.read_text().splitlines()) == 6
    again = benchmark.collect([4, 5], 3, 3, raw)                              # resumable: nothing is recomputed
    assert again.keys() == done.keys() and len(raw.read_text().splitlines()) == 6
    md = benchmark.report(done, [4, 5], 3, tmp_path)
    for needle in ("95%", "Wilson", "Paired comparisons", "QAOA-CVaR p=2", "Warm-start QAOA p=2", "growth per extra junction"):
        assert needle in md
    for f in ("benchmark.svg", "enrichment.svg", "runtime.svg", "results.csv", "results.md"):
        assert (tmp_path / f).stat().st_size > 200
    assert "<svg" in (tmp_path / "benchmark.svg").read_text()
    for r in done.values():                                                   # nothing beats the exact optimum
        assert all(m["cost"] >= r["optimum"] - 1e-6 for m in r["methods"])


def test_simulation_cost_grows_with_qubits():
    t10, mb10 = scaling.measure(10, repeats=2)
    t16, mb16 = scaling.measure(16, repeats=2)
    assert t16 > 4 * t10 and mb16 == pytest.approx(64 * mb10)                 # 2^6 times the memory


def _fake_run(kind, mitigated):
    base = {"p_optimum": 0.12, "p_optimum_ideal": 0.135, "p_optimum_random": 0.031, "hellinger_fidelity": 0.97, "found_optimum": True}
    return {"meta": {"kind": kind, "backend": "ibm_test", "junctions": 5, "p": 2, "shots": 2000,
                     "error_suppression": {"readout_mitigation": mitigated, "dynamical_decoupling": False, "twirling": mitigated}},
            "hardware_circuit": {"depth": 100, "two_qubit_gates": 25}, "metrics": base,
            "metrics_readout_mitigated": {**base, "p_optimum": 0.13} if mitigated else None}


def test_hardware_summary_separates_real_from_simulated(tmp_path):
    (tmp_path / "a.json").write_text(json.dumps(_fake_run("REAL quantum hardware", True)))
    (tmp_path / "b.json").write_text(json.dumps(_fake_run("noise-model simulation (NOT real hardware)", False)))
    text = hardware_report.summary(hardware_report.load(tmp_path))
    real, sim = text.split("## Noise-model simulations")
    assert "ibm_test" in real and "readout-mitigation, twirling" in real and "0.120 → 0.130 (mitigated)" in real
    assert "ibm_test" in sim and "| none |" in sim
    assert "No runs yet." in hardware_report.summary([])
    assert np.isclose(1, 1)
