from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Transaction, User
from app.schemas import CategoryAmount, DashboardSummary, MonthPoint, Period, TransactionOut
from app.services.budgets import budgets_for_month
from app.services.stats import (
    ZERO, add_months, category_breakdown, month_bounds, monthly_series, totals,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def resolve_range(start_date: date | None, end_date: date | None) -> tuple[date, date]:
    if start_date is None and end_date is None:
        return month_bounds(date.today())
    start = start_date or end_date.replace(day=1)
    end = end_date or month_bounds(start)[1]
    if start > end:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "start_date must not be after end_date")
    return start, end


@router.get("/summary", response_model=DashboardSummary)
def summary(
    start_date: date | None = None,
    end_date: date | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Definitions (used consistently across the app):
    - total_balance: LIFETIME net balance = all income - all expenses (ignores the filter).
    - total_income / total_expenses / net_savings: for the selected period only.
    - budgets: for the calendar month containing end_date.
    - monthly_trend: the 6 calendar months ending at end_date's month.
    """
    start, end = resolve_range(start_date, end_date)
    life_inc, life_exp = totals(db, user.id)
    inc, exp = totals(db, user.id, start, end)
    net = inc - exp
    rate = float(round(net * 100 / inc, 1)) if inc > 0 else None

    last_month = end.replace(day=1)
    trend = monthly_series(db, user.id, add_months(last_month, -5), last_month)
    recent = db.scalars(
        select(Transaction).where(Transaction.user_id == user.id)
        .order_by(Transaction.date.desc(), Transaction.id.desc()).limit(6)
    ).all()

    return DashboardSummary(
        period=Period(start_date=start, end_date=end),
        total_balance=life_inc - life_exp,
        total_income=inc,
        total_expenses=exp,
        net_savings=net,
        savings_rate=rate,
        budget_month=f"{last_month.year}-{last_month.month:02d}",
        recent_transactions=[TransactionOut.model_validate(t) for t in recent],
        category_breakdown=[CategoryAmount(**c) for c in category_breakdown(db, user.id, start, end)],
        monthly_trend=[MonthPoint(**m) for m in trend],
        budgets=budgets_for_month(db, user.id, last_month),
    )
