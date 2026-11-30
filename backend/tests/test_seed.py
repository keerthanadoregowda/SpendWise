from sqlalchemy import func, select

from app.config import settings
from app.models import Budget, GoalContribution, Notification, SavingsGoal, Transaction, User
from app.seed import seed_demo
from tests.conftest import SessionLocal


def test_seed_demo_creates_complete_demo_data_idempotently(monkeypatch, client):
    monkeypatch.setattr(settings, "seed_demo", True)
    monkeypatch.setattr(settings, "demo_email", "demo@spendwise.app")
    monkeypatch.setattr(settings, "demo_password", "Demo@12345")

    with SessionLocal() as db:
        msg1 = seed_demo(db)
        assert "created with sample data" in msg1

        # Second run is idempotent
        msg2 = seed_demo(db)
        assert "already exists" in msg2

        demo_user = db.scalar(select(User).where(User.email == "demo@spendwise.app"))
        assert demo_user is not None
        assert demo_user.is_demo is True

        tx_count = db.scalar(select(func.count(Transaction.id)).where(Transaction.user_id == demo_user.id))
        budget_count = db.scalar(select(func.count(Budget.id)).where(Budget.user_id == demo_user.id))
        goal_count = db.scalar(select(func.count(SavingsGoal.id)).where(SavingsGoal.user_id == demo_user.id))
        contrib_count = db.scalar(select(func.count(GoalContribution.id)).where(GoalContribution.user_id == demo_user.id))
        notif_count = db.scalar(select(func.count(Notification.id)).where(Notification.user_id == demo_user.id))

        assert tx_count > 30
        assert budget_count >= 12
        assert goal_count == 3
        assert contrib_count == 7
        assert notif_count >= 2

    # Demo login endpoint works end-to-end
    res = client.post("/api/v1/auth/demo-login")
    assert res.status_code == 200
    assert res.json()["user"]["email"] == "demo@spendwise.app"
