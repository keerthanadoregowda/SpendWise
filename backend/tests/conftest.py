import os
import tempfile

# Must be set before importing app.* so engine uses an isolated SQLite test DB
_fd, _db_path = tempfile.mkstemp(prefix="spendwise_test_", suffix=".db")
os.close(_fd)
os.environ["DATABASE_URL"] = f"sqlite:///{_db_path}"
os.environ["SECRET_KEY"] = "test-secret-key-at-least-32-chars-long"
os.environ["SEED_DEMO"] = "false"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event

from app.categories import ensure_categories
from app.database import Base, SessionLocal, engine
from app.main import app


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


@pytest.fixture(autouse=True)
def clean_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        ensure_categories(db)
    yield


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def register_and_headers(client: TestClient, email: str, name: str = "Test User", password: str = "StrongPass123") -> dict[str, str]:
    res = client.post("/api/v1/auth/register", json={"email": email, "password": password, "full_name": name})
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def get_categories_map(client: TestClient, headers: dict[str, str]) -> dict[tuple[str, str], int]:
    res = client.get("/api/v1/categories", headers=headers)
    assert res.status_code == 200
    return {(c["name"], c["type"]): c["id"] for c in res.json()}
