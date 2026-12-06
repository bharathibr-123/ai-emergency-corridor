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
