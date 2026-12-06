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
> The platform around it (auth, database, API, stream, observability) and the two perception modules in `vision/`
> (camera queue counting, audio siren detection) are real code. Stage 2 (realistic traffic simulator, signal-controller
> interface, benchmark) and stage 3 (trained ETA/queue models) are on the roadmap, not done.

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
| 24 tests pass on SQLite and on PostgreSQL 16; Redis bus test passes against a real Redis | `pytest` (see CI file for the same matrix) |
| Alembic migration builds the schema on SQLite and PostgreSQL; models and migration agree | `alembic upgrade head`, `alembic check` |
| Production mode boots with 2 workers on PostgreSQL and refuses weak secrets | manual run |
| Small load check: 400 authenticated reads, 16 concurrent, 2 workers, PostgreSQL, same machine: ~145 req/s, p50 94 ms, p95 243 ms | informal, not a benchmark |
| **Not yet verified:** Docker image build, the compose stack, the GitHub Actions run, Prometheus scraping, multi-worker live stream end to end | written but untested |

## Roadmap
1. **Realism:** SUMO traffic, signal-controller interface (NTCIP-style), A/B benchmark with confidence intervals.
2. **AI:** trained ETA and queue-prediction models, real traffic video and siren recordings, published accuracy.
3. Feed the live camera count into the simulator's flush-timing engine.

Security design and limits: [docs/SECURITY.md](docs/SECURITY.md) · Runbook: [docs/OPERATIONS.md](docs/OPERATIONS.md)

MIT licensed · built by [Bharathi B R](https://github.com/bharathibr-123)
