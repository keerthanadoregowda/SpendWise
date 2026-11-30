"""Financial aggregation helpers. All money maths uses Decimal; aggregation is DB-agnostic."""
import calendar
from collections import defaultdict
from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Category, Transaction

CENT = Decimal("0.01")
ZERO = Decimal("0.00")


def D(value) -> Decimal:
    if value is None:
        return ZERO
    return Decimal(str(value)).quantize(CENT)


def month_bounds(d: date) -> tuple[date, date]:
    return d.replace(day=1), date(d.year, d.month, calendar.monthrange(d.year, d.month)[1])


def add_months(d: date, n: int) -> date:
    idx = d.year * 12 + (d.month - 1) + n
    return date(idx // 12, idx % 12 + 1, 1)


def totals(db: Session, user_id: int, start: date | None = None, end: date | None = None) -> tuple[Decimal, Decimal]:
    """Return (income, expense) for the optional date range."""
    stmt = select(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0)).where(
        Transaction.user_id == user_id
    )
    if start:
        stmt = stmt.where(Transaction.date >= start)
    if end:
        stmt = stmt.where(Transaction.date <= end)
    rows = dict(db.execute(stmt.group_by(Transaction.type)).all())
    return D(rows.get("income")), D(rows.get("expense"))


def category_breakdown(db: Session, user_id: int, start: date, end: date) -> list[dict]:
    rows = db.execute(
        select(Category.id, Category.name, func.sum(Transaction.amount))
        .join(Category, Category.id == Transaction.category_id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.date >= start,
            Transaction.date <= end,
        )
        .group_by(Category.id, Category.name)
    ).all()
    items = [{"category_id": r[0], "name": r[1], "amount": D(r[2])} for r in rows]
    items.sort(key=lambda x: x["amount"], reverse=True)
    total = sum((i["amount"] for i in items), ZERO)
    for i in items:
        i["percent"] = float(round(i["amount"] * 100 / total, 1)) if total > 0 else 0.0
    return items


def monthly_series(db: Session, user_id: int, first_month: date, last_month: date) -> list[dict]:
    """Income/expense per calendar month from first_month to last_month inclusive (1st-of-month dates)."""
    end = month_bounds(last_month)[1]
    rows = db.execute(
        select(Transaction.date, Transaction.type, Transaction.amount).where(
            Transaction.user_id == user_id,
            Transaction.date >= first_month,
            Transaction.date <= end,
        )
    ).all()
    acc: dict[tuple[int, int], dict[str, Decimal]] = defaultdict(lambda: {"income": ZERO, "expense": ZERO})
    for d, t, a in rows:
        acc[(d.year, d.month)][t] += D(a)
    out, cur = [], first_month
    while cur <= last_month:
        v = acc[(cur.year, cur.month)]
        out.append({
            "month": f"{cur.year}-{cur.month:02d}",
            "label": cur.strftime("%b"),
            "income": v["income"],
            "expense": v["expense"],
        })
        cur = add_months(cur, 1)
    return out
