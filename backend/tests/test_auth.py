from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def test_login_and_me(client: TestClient, seeded_users):
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@test.io", "password": "Password123!"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["user"]["email"] == "admin@test.io"
    assert data["user"]["role"] == "admin"
    assert "access_token" in data

    me_resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {data['access_token']}"},
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["full_name"] == "Admin User"


def test_login_invalid_password(client: TestClient, seeded_users):
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@test.io", "password": "WrongPassword!"},
    )
    assert resp.status_code == 401


def test_unauthenticated_blocked(client: TestClient):
    resp = client.get("/api/v1/auth/me")
    assert resp.status_code == 401


def test_refresh_and_logout(client: TestClient, seeded_users):
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "intern1@test.io", "password": "Password123!"},
    )
    assert login_resp.status_code == 200

    refresh_resp = client.post("/api/v1/auth/refresh")
    assert refresh_resp.status_code == 200
    assert "access_token" in refresh_resp.json()

    logout_resp = client.post("/api/v1/auth/logout")
    assert logout_resp.status_code == 200

    # Refresh after logout must fail
    refresh_after_logout = client.post("/api/v1/auth/refresh")
    assert refresh_after_logout.status_code == 401


def test_deactivated_user_blocked(client: TestClient, seeded_users):
    admin_hdr = auth_headers(client, "admin@test.io")
    intern1_id = str(seeded_users["intern1"].id)

    deact = client.patch(
        f"/api/v1/users/{intern1_id}/status",
        json={"is_active": False},
        headers=admin_hdr,
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "intern1@test.io", "password": "Password123!"},
    )
    assert login_resp.status_code == 403


def test_change_password(client: TestClient, seeded_users):
    hdr = auth_headers(client, "intern1@test.io")
    resp = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "Password123!", "new_password": "NewPassword456!"},
        headers=hdr,
    )
    assert resp.status_code == 200

    old_login = client.post(
        "/api/v1/auth/login",
        json={"email": "intern1@test.io", "password": "Password123!"},
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/v1/auth/login",
        json={"email": "intern1@test.io", "password": "NewPassword456!"},
    )
    assert new_login.status_code == 200
