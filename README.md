# 🚑 AI Emergency Mobility Orchestrator · Mysuru

[![CI](https://github.com/bharathibr-123/ai-emergency-corridor/actions/workflows/ci.yml/badge.svg)](https://github.com/bharathibr-123/ai-emergency-corridor/actions)
![Python](https://img.shields.io/badge/python-3.10%2B-blue) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791) ![FastAPI](https://img.shields.io/badge/FastAPI-009688) ![License](https://img.shields.io/badge/license-MIT-green)

**An ambulance doesn't lose time at a red light. It loses time behind the queue the red light built.**
This platform predicts when each ambulance reaches a junction and opens the green *early enough for the queue to drive
away*, coordinates up to five ambulances, picks a different suitable hospital for each, and gives the cross street its
green time back. Version 2 turns the prototype into a **deployable platform**: PostgreSQL, role-based login, audit
trail, event bus, metrics and a container stack.

![Simulator](docs/img/simulator.png)

> **Honest scope.** The city (traffic, signals, GPS) is a **digital-twin simulation**; no real signals are controlled.
> The platform around it (auth, database, API, stream, observability), the two perception modules in `vision/`
> (camera queue counting, audio siren detection) and the signal optimiser in `optimizer/` are real code. The quantum
> part is a **classical simulation of QAOA circuits built in Qiskit**: there is no quantum hardware and no quantum speed-up.

## Run it
**Development (SQLite, one command)**
```bash
pip install -r requirements.txt
python -m uvicorn app.main:app --port 8000        # or run.bat / ./run.sh
```
The first start prints a generated admin password (or set `EMO_ADMIN_PASSWORD`). Open http://localhost:8000, sign in.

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

**Benchmark** (10 random rush-hour instances per size, `python -m optimizer.benchmark`; full table in
[docs/results/results.md](docs/results/results.md)):

| 12 junctions (12 qubits) | Solution quality (1 = optimal) | Solved optimally | Time |
|---|---|---|---|
| Fixed-time (keep current) | 0.726 | 0% | <1 ms |
| Greedy (independent junctions) | 0.946 | 10% | <1 ms |
| Greedy + local search | 0.970 | 30% | 0.1 ms |
| Random sampling, same 1,024 shots | 0.978 | 40% | 0.3 ms |
| **QAOA p=3** (simulated) | **1.000** | **100%** | 2.3 s |
| Simulated annealing | 1.000 | 100% | 35 ms |

![Benchmark](docs/results/benchmark.svg)

**What this shows, honestly**
* QAOA works: it beats naive control, local search and random sampling at equal shots, and its probability of measuring
  the optimum is **4-18× higher than guessing** (it grows with depth: 5.8× at p=1, 17.6× at p=3 for 12 junctions).
* It does **not** beat classical solvers: simulated annealing finds the optimum every time in about 35 ms, while the
  QAOA simulation needs seconds, and simulating n qubits costs 2^n memory (we stop at 14 in the API, 16 in code).
* The Qiskit circuit and the fast NumPy simulator used inside the optimiser loop give identical probabilities
  (tested to 1e-9); circuit depth and CNOT counts are reported per run (e.g. 12 qubits, p=3: depth 46, 96 CNOTs).
* The ambulance penalty is part of the objective: optimised solutions serve the ambulance in every benchmark instance.
* The queues in the benchmark are generated, not measured; `use_live_queues` swaps in real camera counts per junction.
Method, formulas and limits: [docs/QUANTUM.md](docs/QUANTUM.md).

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
| 33 tests pass on SQLite, and on PostgreSQL 16 with a real Redis (including QAOA-vs-Qiskit agreement and the optimiser API) | `pytest` (see CI file for the same matrix) |
| Alembic migration builds the schema on SQLite and PostgreSQL; models and migration agree | `alembic upgrade head`, `alembic check` |
| Production mode boots with 2 workers on PostgreSQL and refuses weak secrets | manual run |
| Small load check: 400 authenticated reads, 16 concurrent, 2 workers, PostgreSQL, same machine: ~145 req/s, p50 94 ms, p95 243 ms | informal, not a benchmark |
| **Not yet verified:** Docker image build, the compose stack, the GitHub Actions run, Prometheus scraping, multi-worker live stream end to end | written but untested |

## Roadmap
1. Run QAOA on a real quantum backend (IBM Quantum) for small instances and compare with the simulator; add noise models.
2. Multi-phase junctions (one-hot encoding, 2 qubits each) and multi-cycle horizons.
3. **Realism:** SUMO traffic and a signal-controller interface (NTCIP-style); validate the cost model against measured delay.
4. **AI:** trained ETA and queue-prediction models on real video, with published accuracy.

Security design and limits: [docs/SECURITY.md](docs/SECURITY.md) · Runbook: [docs/OPERATIONS.md](docs/OPERATIONS.md)

MIT licensed · built by [Bharathi B R](https://github.com/bharathibr-123)
