import os

os.environ["ENVIRONMENT"] = "test"

from datetime import date, timedelta
from typing import Dict

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.enums import InternshipCompletionStatus, InternshipStatus, UserRole
from app.models.internship import Internship
from app.models.user import User

settings = get_settings()

test_engine = create_engine(settings.TEST_DATABASE_URL, pool_pre_ping=True, future=True)
TestingSessionLocal = sessionmaker(
    bind=test_engine, autocommit=False, autoflush=False, expire_on_commit=False
)


@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture()
def db_session() -> Session:
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client(db_session: Session) -> TestClient:
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def seeded_users(db_session: Session) -> Dict[str, User]:
    admin = User(
        full_name="Admin User",
        email="admin@test.io",
        password_hash=hash_password("Password123!"),
        role=UserRole.ADMIN.value,
        department="Operations",
        is_active=True,
    )
    sup1 = User(
        full_name="Supervisor One",
        email="sup1@test.io",
        password_hash=hash_password("Password123!"),
        role=UserRole.SUPERVISOR.value,
        department="Engineering",
        is_active=True,
    )
    sup2 = User(
        full_name="Supervisor Two",
        email="sup2@test.io",
        password_hash=hash_password("Password123!"),
        role=UserRole.SUPERVISOR.value,
        department="Design",
        is_active=True,
    )
    intern1 = User(
        full_name="Intern One",
        email="intern1@test.io",
        password_hash=hash_password("Password123!"),
        role=UserRole.INTERN.value,
        department="Engineering",
        is_active=True,
    )
    intern2 = User(
        full_name="Intern Two",
        email="intern2@test.io",
        password_hash=hash_password("Password123!"),
        role=UserRole.INTERN.value,
        department="Design",
        is_active=True,
    )
    db_session.add_all([admin, sup1, sup2, intern1, intern2])
    db_session.flush()

    today = date.today()
    db_session.add_all(
        [
            Internship(
                intern_id=intern1.id,
                supervisor_id=sup1.id,
                department="Engineering",
                internship_title="Backend Intern",
                start_date=today - timedelta(days=10),
                end_date=today + timedelta(days=50),
                status=InternshipStatus.ACTIVE.value,
                completion_status=InternshipCompletionStatus.IN_PROGRESS.value,
            ),
            Internship(
                intern_id=intern2.id,
                supervisor_id=sup2.id,
                department="Design",
                internship_title="UI Intern",
                start_date=today - timedelta(days=10),
                end_date=today + timedelta(days=50),
                status=InternshipStatus.ACTIVE.value,
                completion_status=InternshipCompletionStatus.IN_PROGRESS.value,
            ),
        ]
    )
    db_session.commit()
    return {
        "admin": admin,
        "sup1": sup1,
        "sup2": sup2,
        "intern1": intern1,
        "intern2": intern2,
    }


def auth_headers(client: TestClient, email: str, password: str = "Password123!") -> Dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
