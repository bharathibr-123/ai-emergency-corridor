"""Alembic environment: uses the same DATABASE_URL and models as the app."""
from alembic import context

from app import config
from app.db import Base, engine

target_metadata = Base.metadata


def run_migrations_online() -> None:
    with engine().connect() as conn:
        context.configure(connection=conn, target_metadata=target_metadata, render_as_batch=conn.dialect.name == "sqlite")
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
