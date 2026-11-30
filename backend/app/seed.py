"""
Idempotent seed script:  python -m app.seed

1. Always ensures the default categories exist.
2. If SEED_DEMO=true and DEMO_PASSWORD is set, creates the demo user with sample data
   ONLY IF that user does not exist yet. It never touches existing or real users' data.
"""
import calendar
import random
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.categories import ensure_categories
from app.config import settings
from app.database import SessionLocal
from app.models import Budget, Category, GoalContribution, SavingsGoal, Transaction, User
from app.security import hash_password
from app.services.notifications import create_notification_if_new, sync_budget_notifications
from app.services.stats import add_months


def seed_demo(db: Session) -> str:
    if not (settings.seed_demo and settings.demo_password):
        return "Demo seeding disabled (set SEED_DEMO=true and DEMO_PASSWORD to enable)"
    email = settings.demo_email.lower()
    if db.scalar(select(User).where(User.email == email)):
        return f"Demo user {email} already exists - nothing changed"

    user = User(
        email=email, full_name=settings.demo_name,
        hashed_password=hash_password(settings.demo_password), is_demo=True,
    )
    db.add(user)
    db.flush()
    cat = {(c.name, c.type): c.id for c in db.scalars(select(Category)).all()}
    rng = random.Random(7)  # deterministic demo data
    today = date.today()
    first = add_months(today.replace(day=1), -5)

    for i in range(6):
        m = add_months(first, i)
        last_day = calendar.monthrange(m.year, m.month)[1]

        def add(day: int, kind: str, category: str, desc: str, amount: int, method: str = "UPI") -> None:
            d = date(m.year, m.month, min(day, last_day))
            if d > today:
                return
            db.add(Transaction(
                user_id=user.id, category_id=cat[(category, kind)], type=kind,
                amount=Decimal(amount), description=desc, date=d, payment_method=method,
            ))

        add(1, "income", "Salary", "Monthly salary", 85000, "Net Banking")
        if i % 2 == 0:
            add(12, "income", "Freelancing", "Freelance web project", rng.choice([12000, 15000, 18000]))
        if i == 2:
            add(18, "income", "Investments", "Mutual fund dividend", 4200, "Net Banking")
        add(5, "expense", "Rent & Bills", "House rent", 22000, "Net Banking")
        add(8, "expense", "Rent & Bills", "Electricity & internet", rng.randint(1800, 2600))
        for day in (3, 7, 11, 15, 19, 23, 27):
            add(day, "expense", "Food & Dining",
                rng.choice(["Swiggy order", "Groceries", "Restaurant dinner", "Cafe", "Zomato order"]),
                rng.randint(250, 1100), rng.choice(["UPI", "Credit Card", "Cash"]))
        for day in (4, 14, 24):
            add(day, "expense", "Transportation", rng.choice(["Uber ride", "Metro recharge", "Fuel"]),
                rng.randint(150, 600), "UPI")
        for day in (9, 21):
            add(day, "expense", "Shopping", rng.choice(["Amazon order", "Clothing", "Electronics accessory"]),
                rng.randint(900, 2600), "Credit Card")
        add(2, "expense", "Entertainment", "Streaming subscription", 649, "Credit Card")
        add(16, "expense", "Entertainment", "Movie & dinner", rng.randint(700, 1500), "Debit Card")
        if i % 3 == 0:
            add(20, "expense", "Healthcare", "Pharmacy & check-up", rng.randint(500, 1800), "UPI")
        if i in (1, 4):
            add(10, "expense", "Education", "Online course", 2999, "Credit Card")
        if i == 3:
            add(25, "expense", "Travel", "Weekend trip", 14500, "Credit Card")

        if i >= 3:  # budgets for the last three months
            bm = m
            db.add(Budget(user_id=user.id, category_id=None, month=bm, amount=Decimal(60000)))
            for name, amt in (("Food & Dining", 7000), ("Shopping", 4000), ("Transportation", 3000),
                              ("Entertainment", 3000), ("Rent & Bills", 26000)):
                db.add(Budget(user_id=user.id, category_id=cat[(name, "expense")], month=bm, amount=Decimal(amt)))

    db.commit()
    seed_demo_extras(db, user)
    return f"Demo user {email} created with sample data"


def seed_demo_extras(db: Session, user: User) -> None:
    """Seed realistic savings goals, contributions, and notifications for the demo user."""
    today = date.today()

    goals_spec = [
        {
            "name": "Emergency Fund",
            "description": "6 months of essential living expenses in liquid savings.",
            "target": Decimal("150000.00"),
            "target_date": today + timedelta(days=180),
            "contributions": [
                (Decimal("45000.00"), "Initial reserve transfer", today - timedelta(days=90)),
                (Decimal("25000.00"), "Monthly savings allocation", today - timedelta(days=45)),
                (Decimal("25000.00"), "Bonus & freelance surplus", today - timedelta(days=12)),
            ],
        },
        {
            "name": "Laptop Upgrade",
            "description": "Workstation upgrade for development & cloud projects.",
            "target": Decimal("120000.00"),
            "target_date": today + timedelta(days=90),
            "contributions": [
                (Decimal("40000.00"), "Project milestone savings", today - timedelta(days=60)),
                (Decimal("32000.00"), "Monthly tech fund", today - timedelta(days=20)),
            ],
        },
        {
            "name": "Goa Weekend Trip",
            "description": "Flights, stay and food budget for holiday getaway.",
            "target": Decimal("35000.00"),
            "target_date": today - timedelta(days=5),
            "contributions": [
                (Decimal("20000.00"), "First installment", today - timedelta(days=75)),
                (Decimal("15000.00"), "Final top-up", today - timedelta(days=25)),
            ],
        },
    ]

    for spec in goals_spec:
        total = sum((c[0] for c in spec["contributions"]), Decimal("0.00"))
        completed = total >= spec["target"]
        goal = SavingsGoal(
            user_id=user.id,
            name=spec["name"],
            description=spec["description"],
            target_amount=spec["target"],
            current_amount=total,
            target_date=spec["target_date"],
            is_completed=completed,
        )
        db.add(goal)
        db.flush()
        for amt, note, dt in spec["contributions"]:
            db.add(GoalContribution(
                goal_id=goal.id,
                user_id=user.id,
                amount=amt,
                note=note,
                contributed_on=dt,
            ))
        if completed:
            create_notification_if_new(
                db,
                user.id,
                "goal_completed",
                f"Goal achieved: {goal.name}",
                f"Congratulations! You reached your savings target of {goal.target_amount} for {goal.name}.",
                dedupe_key=f"goal:{goal.id}:completed",
            )

    create_notification_if_new(
        db,
        user.id,
        "insight",
        "Welcome to SpendWise Smart Insights",
        "Your 6-month transaction history, category budgets, and savings goals are ready to explore.",
        dedupe_key="demo:welcome",
    )
    db.commit()
    sync_budget_notifications(db, user, today.replace(day=1))


def main() -> None:
    with SessionLocal() as db:
        ensure_categories(db)
        print("[seed] default categories ensured")
        print("[seed]", seed_demo(db))


if __name__ == "__main__":
    main()
