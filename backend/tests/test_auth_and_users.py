from tests.conftest import register_and_headers


def test_register_login_and_me(client):
    res = client.post(
        "/api/v1/auth/register",
        json={"email": "Alice@Example.com", "password": "Password123", "full_name": "Alice Smith"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["user"]["email"] == "alice@example.com"
    assert data["token_type"] == "bearer"

    # Duplicate email returns 409
    dup = client.post(
        "/api/v1/auth/register",
        json={"email": "alice@example.com", "password": "Password123", "full_name": "Alice 2"},
    )
    assert dup.status_code == 409

    # Wrong password returns 401
    bad = client.post("/api/v1/auth/login", json={"email": "alice@example.com", "password": "WrongPassword"})
    assert bad.status_code == 401

    # Valid login + /auth/me
    ok = client.post("/api/v1/auth/login", json={"email": "alice@example.com", "password": "Password123"})
    assert ok.status_code == 200
    token = ok.json()["access_token"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["full_name"] == "Alice Smith"


def test_profile_update_and_password_change(client):
    headers = register_and_headers(client, "bob@example.com", "Bob", "InitialPass123")

    upd = client.put(
        "/api/v1/users/profile",
        headers=headers,
        json={"full_name": "Bob Updated", "currency": "USD", "notify_budget": False},
    )
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "Bob Updated"
    assert upd.json()["currency"] == "USD"
    assert upd.json()["notify_budget"] is False

    # Wrong current password
    bad_pw = client.put(
        "/api/v1/users/password",
        headers=headers,
        json={"current_password": "Wrong", "new_password": "NewPassword123"},
    )
    assert bad_pw.status_code == 400

    # Valid password change
    ok_pw = client.put(
        "/api/v1/users/password",
        headers=headers,
        json={"current_password": "InitialPass123", "new_password": "NewPassword123"},
    )
    assert ok_pw.status_code == 204

    login_new = client.post("/api/v1/auth/login", json={"email": "bob@example.com", "password": "NewPassword123"})
    assert login_new.status_code == 200


def test_health_endpoint(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
