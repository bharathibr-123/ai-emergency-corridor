# Contributing

1. `pip install -r requirements-dev.txt`, then `ruff check .` and `python -m pytest -q` (see the `Makefile` for shortcuts).
2. Changing a database model? Run `alembic revision --autogenerate -m "what changed"`, give any new NOT NULL column a
   `server_default`, and make sure `alembic check` is clean (CI enforces it).
3. New behaviour needs a test. Security-relevant behaviour needs a test for the *failure* case too.
4. The optimiser results in `docs/results` are generated: re-run `python -m optimizer.benchmark` rather than editing them.
5. Never commit `.env`, `*.db`, `*.key`, `storage/` or an IBM Quantum API key.
