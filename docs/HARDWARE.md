# Running QAOA on a real IBM quantum computer

`optimizer/hardware.py` tunes the QAOA angles on the ideal simulator, then runs the **same circuit** on a quantum
chip and compares what comes out with the ideal simulation and with random guessing.

## What you need (all free)
1. An IBM Quantum Platform account (https://quantum.cloud.ibm.com) with an Open Plan instance. The Open Plan gives up to
   10 minutes of quantum runtime per 28 days; a 5-qubit job like ours uses only a few seconds of it (check the usage shown
   on the platform dashboard after your first job).
2. Your **API key** (44 characters). On the platform dashboard, create it and copy it straight away: it is shown only once.
   Treat it like a password: never paste it into code, a README, a screenshot or a commit.
3. `pip install -r requirements-hardware.txt`

## Step by step (Windows PowerShell)
```powershell
# 1. Try the whole pipeline first on a noise-model simulation of an IBM chip (no account, no queue)
python -m optimizer.hardware --backend fake --junctions 5 --p 2

# 2. Give the key to THIS terminal session only (it is not saved anywhere)
$env:IBM_QUANTUM_TOKEN = "paste-your-44-character-key-here"

# 3. Submit to the least busy real device and wait for the result (the queue can take minutes to hours)
python -m optimizer.hardware --backend ibm --junctions 5 --p 2 --shots 2000
```
If you do not want to keep the terminal open for the queue:
```powershell
python -m optimizer.hardware --backend ibm --junctions 5 --p 2 --no-wait      # prints a job id and exits
python -m optimizer.hardware --backend ibm --junctions 5 --p 2 --job-id <the id>   # later: fetch and evaluate
```
Use the same `--junctions`, `--p` and `--seed` when you fetch, so the ideal reference matches the submitted circuit.
Every run writes a JSON file to `docs/hardware/`. Its `meta.kind` says `REAL quantum hardware` or
`noise-model simulation (NOT real hardware)`, so the two can never be mixed up.

## How to read the result
| Metric | Meaning |
|---|---|
| P(measure optimum): random / ideal / this run | chance that one shot is an optimal signal plan. QAOA helps if "this run" is clearly above "random" |
| Expected quality | average solution quality over all shots (1 = every shot optimal) |
| Hellinger fidelity, total variation distance | how close the measured distribution is to the ideal one (1 and 0 = identical) |
| Transpiled depth, two-qubit gates | the circuit that actually ran after mapping onto the chip; more gates = more noise |
| Best sampled cost vs exact optimum | the practical answer: did the best of the shots find the optimal plan? |

## Noise-model simulations (NOT real hardware)
Simulated with the calibration-based noise model of `fake_sherbrooke`, 4,000 shots, QAOA tuned on the ideal simulator:

| Qubits | p | Chip depth / two-qubit gates | P(optimum): random / ideal / noisy | Hellinger fidelity |
|---|---|---|---|---|
| 5 | 1 | 62 / 11 | 0.031 / 0.131 / 0.122 | 0.991 |
| 5 | 2 | 102 / 25 | 0.031 / 0.135 / 0.120 | 0.974 |
| 5 | 3 | 196 / 37 | 0.031 / 0.141 / 0.110 | 0.974 |
| 7 | 2 | 204 / 53 | 0.008 / 0.021 / 0.021 | 0.968 |

Deeper circuits need more gates, so the noisy result drifts away from the ideal one as p grows. These are model results:
a real device can be worse (drift, crosstalk, queue-time calibration changes), so real numbers must be reported separately.

## Honest notes
* Real-device results are not in the repository until you run them yourself with your own account.
* For 4-8 qubits, classical solvers find the optimum instantly; the hardware run demonstrates that the algorithm runs on
  real quantum hardware, not that it is faster.
* Keep `--junctions` at 8 or below: beyond that, noise dominates today's chips.

## Recommended experiment for your own real run (takes three short jobs)
Use the same `--junctions 5 --p 2 --seed 1 --shots 4000` for all three, so only the error suppression changes:
```powershell
python -m optimizer.hardware --backend ibm --junctions 5 --p 2 --shots 4000
python -m optimizer.hardware --backend ibm --junctions 5 --p 2 --shots 4000 --mitigate
python -m optimizer.hardware --backend ibm --junctions 5 --p 2 --shots 4000 --mitigate --dd --twirl
python -m optimizer.hardware_report        # builds docs/hardware/SUMMARY.md with all runs
```
Then repeat with `--p 1`. A good result to report is: real hardware is clearly above random guessing, below the ideal simulator,
and each error-suppression step moves it back towards the ideal. If real hardware is *not* above random for p=2, that is also a
valid finding (the circuit is too deep for the device): report it and show p=1.
