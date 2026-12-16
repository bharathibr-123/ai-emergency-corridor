## What changed and why

## Checks
- [ ] `ruff check .` and `python -m pytest -q` pass
- [ ] New behaviour has a test; model changes have an Alembic migration (`alembic check` is clean)
- [ ] No secrets, `.env`, databases or key files are included
