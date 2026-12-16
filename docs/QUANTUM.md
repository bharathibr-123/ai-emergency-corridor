# Quantum-assisted signal optimisation: method and limits

## 1. The problem
For every junction *i* pick one phase for the next cycle: x_i = 1 (north-south green) or x_i = 0 (east-west green).

    C(x) = sum_i [ q_ew,i * x_i + q_ns,i * (1 - x_i) ]            queue delay: the red approach waits
         - sum_(h-roads) lam_ij (1 - x_i)(1 - x_j)                 green wave on east-west roads
         - sum_(v-roads) lam_ij x_i x_j                            green wave on north-south roads
         + sum_i mu * [x_i != current_i]                           switching (start-up / clearance) loss
         + sum_(ambulances) P * [approach it needs would be red]   emergency priority, P = 4 x peak queue x urgency

`lam_ij = 1.4 * min(queue of the shared direction at i and j)`, `mu = 3`. Every term is linear or a product of two
variables, so C is an exact QUBO. Substituting x = (1 - z)/2 gives an Ising Hamiltonian
`H = const + sum h_i Z_i + sum J_ij Z_i Z_j`, which `optimizer/model.py` builds and `tests/test_optimizer.py` checks
against the brute-force cost of every bit-string.

## 2. QAOA
The state starts as the uniform superposition, then p times applies the cost layer `exp(-i gamma H)` and the mixer
`exp(-i beta sum X_i)`. The 2p angles are tuned with COBYLA (4 random restarts plus a warm start interpolated from the
previous depth) to minimise the expected normalised cost. The final circuit is built with Qiskit's `QAOAAnsatz`,
transpiled to {h, rx, rz, cx} to report depth and CNOT count, executed on Qiskit's exact `Statevector`, and sampled
1,024 times; the best sampled bit-string is the answer. A NumPy simulator performs the thousands of evaluations
inside the tuning loop; it is verified to give the same probabilities as the Qiskit circuit.

## 3. Fair comparison
* **Solution quality** = (worst cost - found cost) / (worst - optimum): 1.0 is optimal.
* **Random sampling with the same number of shots** is included because on a 12-qubit problem 1,024 shots already cover a
  quarter of all 4,096 assignments; a good "best of shots" result alone proves little.
* The fairest QAOA numbers are **P(measure an optimum)** and its **enrichment over a uniformly random guess**.

## 4. Limits
* QAOA is simulated classically: memory doubles per junction, so the API stops at 14 and the code at 16.
  No quantum hardware or noise is involved, and there is no quantum speed-up.
* Classical solvers (simulated annealing, local search) handle 100+ junctions in milliseconds and match or beat QAOA here.
* One binary decision per junction and one cycle is a simplification: real junctions have several phases, turning
  movements and multi-cycle timing. The cost weights are plausible, not calibrated against measured delay.
* The benchmark queues are synthetic rush-hour patterns.

## 5. Improved variants
* **CVaR-QAOA** tunes the angles to minimise the mean of only the best 25% of the measurement distribution instead of the plain mean.
  The answer is the best sampled bit-string, so the good tail is what matters. Measured: 1.4× higher probability of measuring an
  optimum than plain QAOA at the same depth (12 qubits, 30 instances, p = 2e-5).
* **Warm-start QAOA** starts from a state biased towards the greedy + local-search solution (regularised, epsilon = 0.25) and uses a matching
  mixer, so QAOA can only refine a good answer. It helps at 4-6 qubits and gives no significant gain from 8 qubits up; its result is capped by the
  quality of the classical start. This is reported as measured, including the negative part.
Both are verified: the NumPy state used for tuning equals the Qiskit circuit's state to 1e-9, and the CVaR objective is unit-tested
(alpha = 1 is the mean, alpha -> 0 is the best state).

## 6. Error mitigation on hardware (`optimizer/hardware.py`)
* **Readout mitigation:** two calibration circuits (prepare all-0 and all-1) give each qubit's readout confusion matrix; the inverse of the
  tensored matrix is applied to the measured distribution, then negatives are clipped and the result renormalised. Tested exactly on known
  errors and on the noise-model chip (fidelity 0.977 -> 0.996).
* **Dynamical decoupling and Pauli twirling** are IBM Runtime options (`--dd`, `--twirl`); they cannot be simulated here, so their effect is
  only measurable on real hardware. A 3-run ablation protocol is in docs/HARDWARE.md.

## 7. Statistics
Means use a 4,000-resample percentile bootstrap, proportions use the Wilson interval, enrichments use the geometric mean (the correct average for
ratios; values below 0.05× are floored so a total miss counts as very bad), and method comparisons are paired by instance with a Wilcoxon
signed-rank test. A paired test is blank when fewer than 5 instance pairs differ. With 30 instances per size, intervals are
informative but not tight; differences of a few percent at 4-8 qubits should not be over-read.
