# 🚑 AI Emergency Mobility Orchestrator · Mysuru

[![CI](https://github.com/bharathibr-123/ai-emergency-corridor/actions/workflows/ci.yml/badge.svg)](https://github.com/bharathibr-123/ai-emergency-corridor/actions)
![Python](https://img.shields.io/badge/python-3.10%2B-blue) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791) ![FastAPI](https://img.shields.io/badge/FastAPI-009688) ![License](https://img.shields.io/badge/license-MIT-green)

**An ambulance doesn't lose time at a red light. It loses time behind the queue the red light built.**
This platform predicts when each ambulance reaches a junction and opens the green *early enough for the queue to drive
away*, coordinates up to five ambulances, picks a different suitable hospital for each, and gives the cross street its
green time back. Version 2 turns the prototype into a **deployable platform**: PostgreSQL, role-based login, audit
trail, event bus, metrics and a container stack.

![Demo: sign in, full ambulance demo, optimiser and monitor](docs/img/demo.gif)

*(Full-quality video: [docs/img/demo.mp4](docs/img/demo.mp4). Re-record it with `python -m scripts.record_demo`.)*

![Simulator](docs/img/simulator.png)

> **Honest scope.** The city (traffic, signals, GPS) is a **digital-twin simulation**; no real signals are controlled.
> The platform around it (auth, database, API, stream, observability), the two perception modules in `vision/`
> (camera queue counting, audio siren detection) and the signal optimiser in `optimizer/` are real code. The quantum
> part is a **classical simulation of QAOA circuits built in Qiskit**, with an optional script to run the same circuit on real IBM quantum hardware (no real-device results are included yet). There is no quantum speed-up.

## 🌐 Live demo
Public demo (simulated data only): see the **Website** link in this repository's About box, or follow [docs/DEPLOY.md](docs/DEPLOY.md) to deploy your own in a few minutes.
Click **Try the live demo (no password)** on the sign-in page. The free host sleeps when idle, so the first load can take about a minute.
A static, no-login copy of the simulator is `standalone/orchestrator-standalone.html` (works on GitHub Pages).

## Run it
**Development (SQLite, one command)**
```bash
pip install -r requirements.txt
python -m uvicorn app.main:app --port 8000        # or run.bat / ./run.sh
```
The first start prints a generated admin password (or set `EMO_ADMIN_PASSWORD`). Open http://localhost:8000, sign in.
For a presentation, `python -m scripts.demo_setup` creates one account per role and prints their passwords once.

**Production-style (PostgreSQL + Redis + Prometheus)**
```bash
cp .env.example .env        # fill in the secrets (commands are in the file)
docker compose up --build   # add: --profile monitoring
```
| Page | URL |
|---|---|
| Simulator | `/` | 
| Command-centre monitor | `/monitor.html` |
| API docs | `/docs` |
| Health / readiness / metrics | `/healthz` · `/readyz` · `/metrics` |

Offline, no install, no login: open `standalone/orchestrator-standalone.html`.

## What makes it a platform
| Area | Detail |
|---|---|
| Data | PostgreSQL (SQLAlchemy 2), Alembic migrations, indexed schema; SQLite for development |
| Identity | scrypt passwords, password policy, lock-out, JWT; roles `viewer < operator < dispatcher < admin` + write-only `sensor` service accounts |
| Trust model | users log in; **ambulances authenticate with HMAC-signed tokens** (signature, expiry, registry, active mission, freshness, replay nonce) |
| Sessions | tokens carry a version: changing a password, an admin reset or `POST /api/auth/logout-all` revokes every older token at once |
| Hardening | CSP, `X-Frame-Options`, `nosniff` and other security headers, 1.5 MB body limit, rate limits, login lock-out |
| Audit | every login, failed login, user change, dispatch, completion, evidence upload (`GET /api/audit`, admin) |
| Scale | stateless workers, Redis pub/sub shares the live stream across them |
| Operations | JSON logs with request IDs, Prometheus metrics, liveness/readiness probes, alert examples, runbook |
| Delivery | non-root Docker image, compose stack, CI on SQLite **and** PostgreSQL + Redis, migrations-vs-models check |

![Monitor](docs/img/monitor.png)

## ⚛ Quantum-assisted signal optimisation (`optimizer/`)
Each junction chooses north-south or east-west green for the next cycle. The cost adds queue delay, a green-wave bonus
between neighbouring junctions, switching loss and a heavy penalty for stopping an ambulance, which makes the problem
an exact **QUBO / Ising Hamiltonian**. It is solved with **QAOA** (a Qiskit `QAOAAnsatz` circuit, p = 1 to 4 layers) and
compared with brute force, fixed-time control, greedy, greedy + local search, simulated annealing and a random-sampling
control. Open `/optimizer.html` after signing in, or call `POST /api/optimizer/run`.

![Optimiser](docs/img/optimizer.png)

**Benchmark** (30 random rush-hour instances per size, 95% confidence intervals, `python -m optimizer.benchmark`; every
table, paired test and chart is in [docs/results/results.md](docs/results/results.md)). 12 junctions = 12 qubits:

| Method | Quality (1 = optimal) | Solved optimally | Mean time |
|---|---|---|---|
| Fixed-time (keep current) | 0.589 [0.494, 0.680] | 0% | <1 ms |
| Greedy (independent junctions) | 0.914 [0.887, 0.940] | 13% [5, 30] | <1 ms |
| Greedy + local search | 0.964 [0.946, 0.980] | 37% [22, 54] | <1 ms |
| Random sampling, same 1,024 shots | 0.981 [0.973, 0.988] | 30% [17, 48] | 0.2 ms |
| QAOA p=2 | 0.997 [0.995, 0.999] | 73% [56, 86] | 1.4 s |
| QAOA-CVaR p=2 | 0.999 [0.998, 1.000] | 90% [74, 97] | 1.1 s |
| Warm-start QAOA p=2 | 0.990 [0.983, 0.997] | 63% [46, 78] | 1.3 s |
| **QAOA p=3** | **1.000 [0.999, 1.000]** | **97% [83, 99]** | 1.7 s |
| Simulated annealing | 1.000 [1.000, 1.000] | 100% [89, 100] | 24 ms |

![Quality vs size](docs/results/benchmark.svg)
![Enrichment](docs/results/enrichment.svg)

**What the statistics show (paired tests on the same instances, 12 qubits)**
* **Depth helps:** QAOA p=3 measures an optimum 2.5× more often than p=1 (log2 difference +1.33, 30 wins / 0 losses, p = 2e-9).
* **CVaR helps:** CVaR-QAOA beats plain QAOA at equal depth by 1.4× (+0.53 log2 [0.33, 0.71], 24 wins / 5 losses, p = 2e-5).
* **Beats random sampling at equal shots:** quality +0.019 [0.012, 0.027], 21 wins / 0 losses, p = 1e-6. Up to 8 qubits random
  sampling finds the optimum anyway (1,024 shots cover a large share of the search space), so there QAOA shows no advantage.
* **Warm-start is a mixed result:** it clearly helps at 4-6 qubits (+1.0 and +1.4 log2, p < 0.003) but not significantly from
  8 qubits up, and at 12 qubits its final quality is lower (0.990): it inherits the quality of its classical starting point.
* **No advantage over classical solvers:** simulated annealing solves every instance optimally in about 24 ms, while the QAOA
  simulation needs seconds. The measured advantage is only over naive baselines and over guessing.
* **Why we stop at 14-16 qubits:** classical simulation time doubles with every qubit (fit k = 1.01, R² = 0.97; 20 qubits =
  218 ms per layer and 17 MB; 30 qubits would need 16 GB). See [docs/results/simulation_cost.md](docs/results/simulation_cost.md).
* The Qiskit circuit and the fast NumPy simulator used inside the tuning loop give identical probabilities (tested to 1e-9);
  circuit depth and CNOT counts are reported per run. The queues are generated, not measured; `use_live_queues` swaps in real
  camera counts. The ambulance penalty is part of the objective and every optimised solution served the ambulance.
* **Improved methods:** CVaR-QAOA and warm-start QAOA (`optimizer/variants.py`, tick "Add CVaR + warm-start QAOA" on the dashboard).
Method, formulas and limits: [docs/QUANTUM.md](docs/QUANTUM.md).

## 🔬 Run it on a real IBM quantum computer (`optimizer/hardware.py`)
The tuned QAOA circuit can be sent to a real IBM quantum chip (free Open Plan: up to 10 minutes of runtime per 28 days)
and compared with the ideal simulation and with random guessing. Without an account the same pipeline runs on a
noise-model simulation of an IBM chip:
```bash
pip install -r requirements-hardware.txt
python -m optimizer.hardware --backend fake --junctions 5 --p 2        # noise-model simulation, no account
python -m optimizer.hardware --backend ibm  --junctions 5 --p 2        # real device, key in IBM_QUANTUM_TOKEN
```
With `--mitigate`, two extra calibration circuits measure each qubit's readout error and the counts are corrected: on the
noise-model chip this raises the fidelity to the ideal output from 0.977 to 0.996. `--dd` and `--twirl` switch on IBM's
dynamical decoupling and Pauli twirling (real devices only). `python -m optimizer.hardware_report` tabulates all runs.
In the noise-model runs, a 5-qubit p=3 circuit grows from depth 43 to depth 196 on the chip, and the chance of measuring
the optimum falls from 0.141 (ideal) to 0.110, still 3.5× better than random guessing (0.031). **Real-device results are
not included yet**: add yours to `docs/hardware/` after your own run. Full guide: [docs/HARDWARE.md](docs/HARDWARE.md).

## The system itself
Predictive queue release (`queue × learned discharge rate + start-up + clearance + safety`), self-calibrating junctions,
payback green, 5-ambulance conflict handling, hospital choice, Life-vs-City decision engine, Dasara and rain modes,
simulated enforcement evidence, time-loss map. Details and formulas: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Real sensors** (`pip install -r requirements-vision.txt`):
```bash
python -m vision.queue_counter  --demo --post http://localhost:8000 --user cam-j6     # password in EMO_SENSOR_PASSWORD
python -m vision.siren_detector --demo --post http://localhost:8000 --user cam-j6
```
Create the `sensor` account first: `python -m scripts.create_user cam-j6 sensor`. On the built-in test footage the queue
counter is exact for 0-8 cars and the siren detector separates siren from noise, horn and engine rumble; neither has been
validated on real field recordings yet.

## Verified (and what is not)
| Checked | How |
|---|---|
| 63 tests pass on SQLite (88% coverage, CI gate 80%); all 64 pass on PostgreSQL 16 with a real Redis (QAOA-vs-Qiskit agreement, variants, statistics, mitigation, the optimiser API, the noisy-chip pipeline) | `pytest` (see CI file for the same matrix) |
| Alembic migration builds the schema on SQLite and PostgreSQL; models and migration agree | `alembic upgrade head`, `alembic check` |
| Production mode boots with 2 workers on PostgreSQL and refuses weak secrets | manual run |
| Small load check: 400 authenticated reads, 16 concurrent, 2 workers, PostgreSQL, same machine: ~145 req/s, p50 94 ms, p95 243 ms | informal, not a benchmark |
| **Not yet verified:** Docker image build, the compose stack, the GitHub Actions run, Prometheus scraping, multi-worker live stream end to end | written but untested |

## Development
`make install`, `make lint` (ruff), `make test`, `make cov`, `make demo`, `make benchmark` (Windows without make: the command is shown next to each target in the `Makefile`). CI runs lint, tests with a coverage gate, the PostgreSQL + Redis matrix, the migration check and the Docker build. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Roadmap
1. Run the hardware script with a real IBM account and publish those results next to the simulation.
2. Multi-phase junctions (one-hot encoding, 2 qubits each) and multi-cycle horizons.
3. **Realism:** SUMO traffic and a signal-controller interface (NTCIP-style); validate the cost model against measured delay.
4. **AI:** trained ETA and queue-prediction models on real video, with published accuracy.

Security design and limits: [docs/SECURITY.md](docs/SECURITY.md) · Runbook: [docs/OPERATIONS.md](docs/OPERATIONS.md)

MIT licensed · built by [Bharathi B R](https://github.com/bharathibr-123)
