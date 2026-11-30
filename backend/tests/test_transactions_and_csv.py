import csv
import io

from tests.conftest import get_categories_map, register_and_headers


def test_transaction_crud_filters_and_isolation(client):
    h1 = register_and_headers(client, "u1@example.com")
    h2 = register_and_headers(client, "u2@example.com")
    cats = get_categories_map(client, h1)

    # Category type mismatch fails with 422
    bad = client.post(
        "/api/v1/transactions",
        headers=h1,
        json={
            "type": "expense",
            "amount": "500.00",
            "description": "Wrong cat",
            "category_id": cats[("Salary", "income")],
            "date": "2026-11-01",
            "payment_method": "UPI",
        },
    )
    assert bad.status_code == 422

    # Create income & expenses
    r1 = client.post(
        "/api/v1/transactions",
        headers=h1,
        json={
            "type": "income",
            "amount": "50000.00",
            "description": "Monthly Salary",
            "category_id": cats[("Salary", "income")],
            "date": "2026-11-01",
            "payment_method": "Net Banking",
        },
    )
    assert r1.status_code == 201
    tx1 = r1.json()["id"]

    r2 = client.post(
        "/api/v1/transactions",
        headers=h1,
        json={
            "type": "expense",
            "amount": "1250.50",
            "description": "Grocery Market",
            "category_id": cats[("Food & Dining", "expense")],
            "date": "2026-11-05",
            "payment_method": "UPI",
            "notes": "Weekly vegetables",
        },
    )
    assert r2.status_code == 201
    tx2 = r2.json()["id"]

    # User 2 cannot access User 1's transaction
    assert client.get(f"/api/v1/transactions/{tx2}", headers=h2).status_code == 404
    assert client.delete(f"/api/v1/transactions/{tx2}", headers=h2).status_code == 404

    # Search and filter
    listed = client.get("/api/v1/transactions", headers=h1, params={"q": "Grocery", "type": "expense"})
    assert listed.status_code == 200
    body = listed.json()
    assert body["total"] == 1
    assert body["items"][0]["id"] == tx2
    assert body["total_expense"] == "1250.50"

    # Update
    upd = client.put(
        f"/api/v1/transactions/{tx2}",
        headers=h1,
        json={
            "type": "expense",
            "amount": "1500.00",
            "description": "Grocery Market Updated",
            "category_id": cats[("Food & Dining", "expense")],
            "date": "2026-11-05",
            "payment_method": "Credit Card",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["amount"] == "1500.00"

    # Delete
    assert client.delete(f"/api/v1/transactions/{tx1}", headers=h1).status_code == 204
    assert client.get(f"/api/v1/transactions/{tx1}", headers=h1).status_code == 404


def test_csv_export_and_formula_safety(client):
    headers = register_and_headers(client, "csv@example.com")
    cats = get_categories_map(client, headers)

    client.post(
        "/api/v1/transactions",
        headers=headers,
        json={
            "type": "expense",
            "amount": "200.00",
            "description": "=SUM(A1:A2)",
            "category_id": cats[("Food & Dining", "expense")],
            "date": "2026-11-10",
            "payment_method": "Cash",
            "notes": "+cmd|calc",
        },
    )
    res = client.get("/api/v1/transactions/export", headers=headers)
    assert res.status_code == 200
    assert "text/csv" in res.headers["content-type"]
    rows = list(csv.reader(io.StringIO(res.text)))
    assert rows[0] == ["Date", "Type", "Description", "Category", "Payment Method", "Amount", "Notes"]
    assert rows[1][2] == "'=SUM(A1:A2)"
    assert rows[1][5] == "200.00"
    assert rows[1][6] == "'+cmd|calc"
