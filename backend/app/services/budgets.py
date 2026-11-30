from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Budget, Transaction
from app.schemas import BudgetOut
from app.services.stats import D, ZERO, month_bounds


def spent_map(db: Session, user_id: int, month_start: date) -> dict[int, Decimal]:
    """Expense totals per category for the month (computed live from transactions)."""
    start, end = month_bounds(month_start)
    rows = db.execute(
        select(Transaction.category_id, func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.date >= start,
            Transaction.date <= end,
        ).group_by(Transaction.category_id)
    ).all()
    return {cid: D(v) for cid, v in rows}


def status_for(spent: Decimal, amount: Decimal) -> str:
    pct = spent * 100 / amount
    if pct > 100:
        return "exceeded"
    if pct == 100:
        return "reached"
    if pct >= 80:
        return "warning"
    return "ok"


def budget_out(b: Budget, smap: dict[int, Decimal]) -> BudgetOut:
    spent = sum(smap.values(), ZERO) if b.category_id is None else smap.get(b.category_id, ZERO)
    amount = D(b.amount)
    return BudgetOut(
        id=b.id,
        category_id=b.category_id,
        category_name="Overall monthly budget" if b.category is None else b.category.name,
        month=f"{b.month.year}-{b.month.month:02d}",
        amount=amount,
        spent=spent,
        remaining=amount - spent,
        percent_used=float(round(spent * 100 / amount, 1)),
        status=status_for(spent, amount),
    )


def budgets_for_month(db: Session, user_id: int, month_start: date) -> list[BudgetOut]:
    rows = db.scalars(
        select(Budget).where(Budget.user_id == user_id, Budget.month == month_start).order_by(Budget.id)
    ).all()
    smap = spent_map(db, user_id, month_start)
    out = [budget_out(b, smap) for b in rows]
    out.sort(key=lambda x: (x.category_id is not None, -x.percent_used))
    return out
