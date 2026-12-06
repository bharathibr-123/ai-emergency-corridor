# Operations runbook

**Start (production):** `cp .env.example .env`, fill the secrets, `docker compose up --build`. Add `--profile monitoring` for Prometheus.
**First admin:** created from `EMO_ADMIN_PASSWORD` on the first start. Create other users with the admin API or
`python -m scripts.create_user alice dispatcher` (use a `sensor` account for cameras and microphones).
**Migrations:** the container runs `alembic upgrade head` on start. After changing a model: `alembic revision --autogenerate -m "..."`; CI fails if models and migrations disagree (`alembic check`).
**Scaling:** more than one worker needs `EMO_REDIS_URL`, otherwise monitors only see snapshots from the worker they landed on.
**Health:** `/healthz` liveness, `/readyz` readiness (database, Redis). **Metrics:** `/metrics`; sample alerts in `deploy/alerts.example.yml`.
**Backups:** back up the PostgreSQL volume and the `evidence` volume together.
**Incident - suspected token abuse:** check `emo_priority_requests_total{result="rejected"}` and `GET /api/audit`; disable the account (`PATCH /api/auth/users/NAME {"active": false}`) and rotate `EMO_SIGNING_KEY` (invalidates every issued ambulance token).

**Optimiser load:** `/api/optimizer/run` is CPU-heavy (a 12-junction QAOA run takes about 5 s). At most two run at once per worker (others get 503); it needs the `operator` role and is rate-limited and audited.
