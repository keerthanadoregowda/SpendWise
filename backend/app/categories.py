from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Category

INCOME_CATEGORIES = ["Salary", "Freelancing", "Business", "Investments", "Other Income"]
EXPENSE_CATEGORIES = [
    "Food & Dining", "Shopping", "Transportation", "Education", "Healthcare",
    "Entertainment", "Rent & Bills", "Travel", "Other",
]


def ensure_categories(db: Session) -> None:
    """Idempotent: inserts only the missing default categories."""
    existing = {(c.name, c.type) for c in db.scalars(select(Category)).all()}
    for name in INCOME_CATEGORIES:
        if (name, "income") not in existing:
            db.add(Category(name=name, type="income"))
    for name in EXPENSE_CATEGORIES:
        if (name, "expense") not in existing:
            db.add(Category(name=name, type="expense"))
    db.commit()
