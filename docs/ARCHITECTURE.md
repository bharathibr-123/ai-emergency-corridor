# Architecture

> v2.0: the backend is now the `app/` package (SQLAlchemy on PostgreSQL or SQLite, JWT roles, event bus). The diagram below shows the logical flow; the platform section at the end lists what changed.

```
 ┌──────────────────────────── Browser: simulator (frontend/index.html) ───────────────────────────┐
 │ Digital twin: road network · ~800 vehicles · pedestrians · 20 signal controllers               │
 │ Engines: prediction → routing (time-dependent Dijkstra) → hospital choice → Life-vs-City       │
 │          → queue-flush timing → fleet conflict coordinator → signal state machine              │
 │ Outputs: Junction Lens · phone alerts · enforcement camera · voice · siren · report · heatmap  │
 │ Backend client (12-city-enforcement-voice-backend.js → API)                                     │
 └───────────────┬───────────────────────────────────────────────────────────┬────────────────────┘
       REST (JSON) │ dispatch · priority-request · complete · violations · events │ WebSocket /ws/live
 ┌───────────────▼───────────────────────────────────────────────────────────▼────────────────────┐
 │ FastAPI backend (backend/main.py)                                                              │
 │  security.py  HMAC-SHA256 tokens, expiry  │ database.py  SQLite: missions, requests, nonces,   │
 │  checks: signature · expiry · registry ·   │              violations, events                    │
 │  active mission · freshness · replay       │ storage/evidence/*.jpg                             │
 │  Hub: simulator snapshot → all monitors    │                                                     │
 └───────────────────────────────────────────────┬────────────────────────────────────────────────┘
                                                 │ WebSocket + REST
                              ┌──────────────────▼──────────────────┐
                              │ Command-centre monitor (monitor.html)│
                              └──────────────────────────────────────┘
```

## Frontend modules (`frontend/js`, loaded in order)
| File | Responsibility |
|---|---|
| 00-setup | helpers, seeded random generator, formatting |
| 01-world | junctions, roads, hospitals (simplified Mysuru layout) |
| 02-vehicles | vehicle types and styles |
| 03-signal-controller | per-junction controller: phases, priority modes, all-red safety, payback green |
| 04-network | simulated link with latency and failure → local safe mode |
| 05-routing-auth | travel times, Dijkstra routing, local token check |
| 06-state | global simulation state |
| 07-vehicle-sim | car following, lanes, yielding, red-light queues |
| 08-ambulances-corridor | ambulance motion, queue blocking, corridor manager, activation distance |
| 09-life-vs-city-clinical-siren | decision engine, patient acuity, virtual siren / VMS |
| 10-orchestrator-engines | traffic + prediction engines, route candidates, hospitals, vision, what-if, fleet coordinator |
| 11-queue-flush-lens | live queue count, self-calibrating flush timing, Junction Lens |
| 12-city-enforcement-voice-backend | Dasara/rain, enforcement camera, time-loss map, phone alert, backend client, siren, voice |
| 13-mission-flow | dispatch, crossing ambulance, mission lifecycle |
| 14-reset | scenarios and reset |
| 15-rendering | canvas drawing |
| 16-replay | snapshot recorder and replay |
| 17/18 ui | panels, report, judge mode |
| 19-demo | scripted demo steps |
| 20-loop, 21-wiring | main loop, button handlers |

## Key formulas
* **Early-green lead time** = 5 s clearance + (2 s start-up + queue × discharge rate) + 4 s safety
* **Discharge rate** learned per junction: `h ← 0.6·h + 0.4·(measured_flush − 2) / queue`
* **Life-vs-City**: patient value `(wait + flush) × K × w` vs city cost `r × H²` (K by severity, w by acuity, H = hold time)
* **Payback green** = min(14 s, 0.5 × time the cross street was held)
* **Fleet conflict**: same junction, crossing roads, |ΔETA| < 18 s → lower score reroutes if ≤ 12 s, else sequenced

## Real-world mapping
| Simulated here | Real deployment |
|---|---|
| Vehicle GPS from the twin | 108 ambulance GPS/AVL feed |
| Queue count from the twin | Junction camera analytics (vehicle counting) |
| Siren "heard" within 700 m | Roadside acoustic sensor |
| Signal controller state machine | City ITMS / adaptive signal controller API |
| Phone alert panel | Navigation-app / connected-driver notification |
| Evidence card | Enforcement camera + e-challan workflow (with legal review) |


## Real sensing layer (v1.1)
`vision/` holds two **real** (not simulated) perception modules that feed the backend over REST:

| Module | Method | Output |
|---|---|---|
| `vision/queue_counter.py` | Empty-road reference + lane-polygon difference (OpenCV), or YOLO vehicle detection with `--yolo` | queue length per junction -> `POST /api/sensors/queue` |
| `vision/siren_detector.py` | 40 ms FFT frames: tonal peak in 500-1800 Hz that sweeps >= 250 Hz over 2 s (NumPy only) | siren yes/no + pitch -> `POST /api/sensors/siren` |

The command-centre monitor shows the latest reading per junction (`GET /api/sensors/latest`). The simulator's own queue
counts are still simulated; wiring the live camera count into the simulator's flush-timing engine is the next step.

## Platform (v2.0)
```
 Browser simulator / monitor ──HTTPS + JWT──▶  API workers (FastAPI, N processes)
 Sensor service accounts (vision/) ───────────▶   ├─ security.py   scrypt passwords · JWT · roles · ambulance HMAC tokens
                                                  ├─ audit.py      append-only audit_log
                                                  ├─ observability JSON logs · request IDs · /metrics (Prometheus)
                                                  └─ eventbus.py   in-process, or Redis pub/sub across workers
                                                       │                         │
                                                PostgreSQL (SQLAlchemy,     Redis (live stream)
                                                Alembic migrations)
```
| Concern | Design |
|---|---|
| Identity | scrypt-hashed passwords, password policy, lock-out after repeated failures, short-lived HS256 JWT; role and `active` flag are read from the database on every request, so disabling a user is immediate |
| Authorisation | viewer < operator < dispatcher < admin, plus write-only `sensor` service accounts; WebSocket checks the same roles |
| Device trust | Ambulance priority requests are *not* user logins: they carry an HMAC-signed emergency token (signature, expiry, registry, active mission, freshness, replay nonce) |
| Audit | every login, failed login, user change, dispatch, completion and evidence upload is recorded with actor, IP and request ID |
| Scale | stateless API workers; `EMO_REDIS_URL` shares the live stream between them; connection pooling and `pool_pre_ping` for PostgreSQL |
| Operability | `/healthz` (liveness), `/readyz` (database + Redis), `/metrics`, JSON logs with request IDs, Alembic migrations checked in CI |
| Fail-safe | production refuses to start with weak or missing secrets; slow WebSocket consumers drop old frames instead of blocking |
