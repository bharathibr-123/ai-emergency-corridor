# Changelog

## 2.5.0 - public demo deployment
* `EMO_DEMO_MODE`: one-click, password-free sign-in as a limited demo dispatcher (audited, no admin rights).
* Deployment limits `EMO_OPT_MAX_QUBITS` and `EMO_OPT_MAX_P`, shown on the optimiser page; `/api/health` reports demo mode and limits.
* `render.yaml` blueprint, Dockerfile honours `PORT`, docs/DEPLOY.md (Render, GitHub Pages and Hugging Face fallbacks, keep-alive).
* 2 new tests.

## 2.4.0 - better quantum methods and statistics
* **CVaR-QAOA** and **warm-start QAOA** (`optimizer/variants.py`), available in the API (`variants: true`) and on the dashboard.
* **Readout-error mitigation** plus dynamical-decoupling and twirling options for real IBM runs; `optimizer/hardware_report.py` tabulates runs.
* **Statistics:** 30 instances per size, bootstrap and Wilson 95% intervals, paired Wilcoxon tests, enrichment charts (`optimizer/stats.py`).
* **Scaling study:** measured classical simulation cost up to 20 qubits (`optimizer/scaling.py`).
* Tests for all of the above.

## 2.3.0 - hardening and tooling
* **Sessions:** token versioning; `POST /api/auth/change-password`, `POST /api/auth/logout-all`, admin password reset revoke all older tokens (migration 0003).
* **Headers and limits:** CSP, X-Frame-Options, nosniff, Referrer/Permissions policy, HSTS behind HTTPS in production, 1.5 MB body cap.
* **Optimiser page:** run history, reopen past runs, export JSON and CSV.
* **Demo:** recorded demo GIF and MP4 (`scripts/record_demo.py`), `scripts/demo_setup.py` creates demo accounts.
* **Quality:** ruff lint, coverage gate (84%), pre-commit, Dependabot, issue/PR templates, CONTRIBUTING, SECURITY policy, `.gitattributes` (no more CRLF warnings), Makefile.
* 45 tests.

## 2.2.0 - hardware path
* `optimizer/hardware.py`: run the tuned QAOA circuit on a noise-model simulation of an IBM chip or on a real IBM quantum computer (Qiskit Runtime), with fidelity, P(optimum) and quality compared against the ideal simulator and random guessing.
* Credentials only via environment variable or saved account; result files record whether the run was real hardware or a simulation.
* docs/HARDWARE.md step-by-step guide; 5 new tests.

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
