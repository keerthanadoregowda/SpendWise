from datetime import date

from tests.conftest import get_categories_map, register_and_headers


def test_analytics_overview(client):
    headers = register_and_headers(client, "analytics@example.com")
    cats = get_categories_map(client, headers)

    # Prior month expense
    client.post(
        "/api/v1/transactions",
        headers=headers,
        json={
            "type": "expense",
            "amount": "2000.00",
            "description": "Oct groceries",
            "category_id": cats[("Food & Dining", "expense")],
            "date": "2026-10-10",
            "payment_method": "Cash",
        },
    )
    # Current period income + expenses
    client.post(
        "/api/v1/transactions",
        headers=headers,
        json={
            "type": "income",
            "amount": "40000.00",
            "description": "Salary",
            "category_id": cats[("Salary", "income")],
            "date": "2026-11-01",
            "payment_method": "Net Banking",
        },
    )
    client.post(
        "/api/v1/transactions",
        headers=headers,
        json={
            "type": "expense",
            "amount": "3000.00",
            "description": "Electronics",
            "category_id": cats[("Shopping", "expense")],
            "date": "2026-11-08",
            "payment_method": "Credit Card",
        },
    )

    res = client.get(
        "/api/v1/analytics/overview",
        headers=headers,
        params={"start_date": "2026-11-01", "end_date": "2026-11-30", "months": 6},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["total_income"] == "40000.00"
    assert body["total_expenses"] == "3000.00"
    assert body["net_savings"] == "37000.00"
    assert body["transaction_count"] == 2
    assert len(body["monthly_trend"]) == 6
    assert len(body["daily_spending"]) == 30
    assert body["payment_methods"][0]["method"] == "Credit Card"
    assert body["top_expenses"][0]["description"] == "Electronics"


def test_savings_goals_and_contributions_and_completion_notification(client):
    headers = register_and_headers(client, "goals@example.com")

    g = client.post(
        "/api/v1/goals",
        headers=headers,
        json={"name": "Emergency Fund", "target_amount": "10000.00", "description": "Rainy day"},
    )
    assert g.status_code == 201
    goal_id = g.json()["id"]
    assert g.json()["current_amount"] == "0.00"
    assert g.json()["is_completed"] is False

    # Add partial contribution
    c1 = client.post(
        f"/api/v1/goals/{goal_id}/contributions",
        headers=headers,
        json={"amount": "4000.00", "note": "Part 1"},
    )
    assert c1.status_code == 201
    assert c1.json()["current_amount"] == "4000.00"
    assert c1.json()["percent_complete"] == 40.0
    assert c1.json()["is_completed"] is False

    # Complete the goal
    c2 = client.post(
        f"/api/v1/goals/{goal_id}/contributions",
        headers=headers,
        json={"amount": "6000.00", "note": "Final"},
    )
    assert c2.status_code == 201
    assert c2.json()["current_amount"] == "10000.00"
    assert c2.json()["is_completed"] is True
    contrib_id = c2.json()["contributions"][0]["id"]

    # Goal completed notification exists
    notifs = client.get("/api/v1/notifications", headers=headers).json()
    assert any(n["type"] == "goal_completed" for n in notifs["items"])

    # Remove contribution -> goal reverts to incomplete
    del_c = client.delete(f"/api/v1/goals/{goal_id}/contributions/{contrib_id}", headers=headers)
    assert del_c.status_code == 204
    refetched = client.get(f"/api/v1/goals/{goal_id}", headers=headers).json()
    assert refetched["current_amount"] == "4000.00"
    assert refetched["is_completed"] is False


def test_insights_and_budget_notifications_dedupe(client):
    headers = register_and_headers(client, "insights@example.com")
    cats = get_categories_map(client, headers)
    today = date.today()
    ym = f"{today.year}-{today.month:02d}"

    # Create budget for current month
    b = client.post(
        "/api/v1/budgets",
        headers=headers,
        json={"category_id": cats[("Food & Dining", "expense")], "month": ym, "amount": "1000.00"},
    )
    assert b.status_code == 201

    # Add income and over-budget expense in current month
    client.post(
        "/api/v1/transactions",
        headers=headers,
        json={
            "type": "income",
            "amount": "20000.00",
            "description": "Salary",
            "category_id": cats[("Salary", "income")],
            "date": today.isoformat(),
            "payment_method": "Net Banking",
        },
    )
    client.post(
        "/api/v1/transactions",
        headers=headers,
        json={
            "type": "expense",
            "amount": "1200.00",
            "description": "Dinner party",
            "category_id": cats[("Food & Dining", "expense")],
            "date": today.isoformat(),
            "payment_method": "UPI",
        },
    )

    # Smart insights reflect exceeded budget and strong savings rate
    ins = client.get("/api/v1/insights", headers=headers, params={"month": ym})
    assert ins.status_code == 200
    ids = {i["id"] for i in ins.json()["insights"]}
    assert "budgets-exceeded" in ids
    assert "savings-rate-strong" in ids

    # Notifications are created and deduplicated across repeated fetches
    n1 = client.get("/api/v1/notifications", headers=headers).json()
    n2 = client.get("/api/v1/notifications", headers=headers).json()
    exceeded_items = [n for n in n2["items"] if n["type"] == "budget_exceeded"]
    assert len(exceeded_items) == 1
    assert n1["unread_count"] == n2["unread_count"] >= 1

    # Mark read & mark all read
    nid = exceeded_items[0]["id"]
    assert client.post(f"/api/v1/notifications/{nid}/read", headers=headers).json()["is_read"] is True
    assert client.post("/api/v1/notifications/read-all", headers=headers).status_code == 204
    n3 = client.get("/api/v1/notifications", headers=headers).json()
    assert n3["unread_count"] == 0
