import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["EMO_ENV"] = "test"
os.environ["EMO_STORAGE"] = _tmp
os.environ["EMO_DATABASE_URL"] = os.environ.get("EMO_TEST_DATABASE_URL", f"sqlite:///{_tmp}/test.db")
os.environ["EMO_ADMIN_PASSWORD"] = "Adm1n-Passw0rd!"

import pytest  # noqa: E402

ADMIN = ("admin", "Adm1n-Passw0rd!")


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from app.db import Base, engine
    from app.main import app
    Base.metadata.drop_all(engine())            # start every run from an empty schema (also on PostgreSQL)
    with TestClient(app) as c:
        yield c


def login(client, user, pw):
    r = client.post("/api/auth/login", json={"username": user, "password": pw})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["access_token"]}


@pytest.fixture(scope="session")
def admin(client):
    return login(client, *ADMIN)


@pytest.fixture(scope="session")
def users(client, admin):
    out = {}
    for role in ("viewer", "operator", "dispatcher", "sensor"):
        r = client.post("/api/auth/users", headers=admin, json={"username": f"t-{role}", "password": "Passw0rd-" + role, "role": role})
        assert r.status_code == 201, r.text
        out[role] = login(client, f"t-{role}", "Passw0rd-" + role)
    out["admin"] = admin
    return out
