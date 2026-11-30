from tests.conftest import get_categories_map, register_and_headers


def test_budgets_and_live_dashboard_math(client):
    headers = register_and_headers(client, "dash@example.com")
    cats = get_categories_map(client, headers)

    # Prior month transaction to verify lifetime balance vs period totals
    client.post(
        "/api/v1/transactions",
        headers=headers,
        json={
            "type": "income",
            "amount": "10000.00",
            "description": "October Freelance",
            "category_id": cats[("Freelancing", "income")],
            "date": "2026-10-15",
            "payment_method": "Net Banking",
        },
    )
    # Current month transactions
    client.post(
        "/api/v1/transactions",
        headers=headers,
        json={
            "type": "income",
            "amount": "50000.00",
            "description": "Nov Salary",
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
            "amount": "4500.00",
            "description": "Dining",
            "category_id": cats[("Food & Dining", "expense")],
            "date": "2026-11-03",
            "payment_method": "UPI",
        },
    )

    # Overall budget & Food budget for 2026-11
    b_overall = client.post(
        "/api/v1/budgets",
        headers=headers,
        json={"category_id": None, "month": "2026-11", "amount": "20000.00"},
    )
    assert b_overall.status_code == 201
    assert b_overall.json()["status"] == "ok"

    b_food = client.post(
        "/api/v1/budgets",
        headers=headers,
        json={"category_id": cats[("Food & Dining", "expense")], "month": "2026-11", "amount": "5000.00"},
    )
    assert b_food.status_code == 201
    assert b_food.json()["percent_used"] == 90.0
    assert b_food.json()["status"] == "warning"

    # Duplicate budget conflict -> 409
    dup = client.post(
        "/api/v1/budgets",
        headers=headers,
        json={"category_id": None, "month": "2026-11", "amount": "25000.00"},
    )
    assert dup.status_code == 409

    # Dashboard summary for November 2026
    summary = client.get(
        "/api/v1/dashboard/summary",
        headers=headers,
        params={"start_date": "2026-11-01", "end_date": "2026-11-30"},
    )
    assert summary.status_code == 200
    d = summary.json()
    # Lifetime balance = 10000 + 50000 - 4500 = 55500
    assert d["total_balance"] == "55500.00"
    assert d["total_income"] == "50000.00"
    assert d["total_expenses"] == "4500.00"
    assert d["net_savings"] == "45500.00"
    assert d["savings_rate"] == 91.0
    assert len(d["budgets"]) == 2
