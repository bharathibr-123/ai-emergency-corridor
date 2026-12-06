# Changelog

## 2.1.0 - quantum-assisted optimiser
* `optimizer/`: signal-phase QUBO/Ising model with green wave, switching loss and ambulance priority.
* QAOA (Qiskit circuits, exact simulation) versus brute force, greedy, local search, simulated annealing and a random-sampling control.
* `POST /api/optimizer/run`, run history, `/optimizer.html` dashboard, Prometheus counter, audit entries, optional live camera queues.
* Benchmark script with CSV, Markdown table and chart; method write-up in docs/QUANTUM.md.
* Migration 0002; 33 tests (9 new); `qiskit` and `scipy` are now dependencies.

## 2.0.0 - platform release
* **Data:** PostgreSQL via SQLAlchemy 2 (SQLite for development), Alembic migrations, indexed schema.
* **Identity:** JWT login, scrypt passwords, role-based access (viewer/operator/dispatcher/admin/sensor), account lock-out, immediate revocation.
* **Audit log** of security-relevant actions (admin API).
* **Event bus:** Redis pub/sub so several API workers share the live stream.
* **Observability:** structured JSON logs, request IDs, Prometheus metrics, `/healthz` and `/readyz`, sample alert rules.
* **Delivery:** non-root Docker image, compose stack (Postgres + Redis + app + optional Prometheus), CI on SQLite and PostgreSQL + Redis.
* **Tests:** 24 (platform, RBAC, signed tokens, evidence, sensors, bus, migrations, vision) + Redis test when `EMO_TEST_REDIS_URL` is set.
* **Breaking:** every API call except health checks and priority requests now needs a login; the API-key mode of 1.1 is gone.

## 1.1.0
Real camera queue counter and siren detector, sensor API, rate limiting, Docker, CI.

## 1.0.0
Digital-twin simulator, predictive queue release, multi-ambulance coordination, signed-token backend, live monitor.
