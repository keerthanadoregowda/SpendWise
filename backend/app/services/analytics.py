"""Analytics aggregations computed live from PostgreSQL transactions."""
from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Category, Transaction
from app.services.stats import (
    D, ZERO, add_months, category_breakdown, monthly_series, totals,
)


def category_breakdown_by_type(db: Session, user_id: int, tx_type: str, start: date, end: date) -> list[dict]:
    if tx_type == "expense":
        return category_breakdown(db, user_id, start, end)
    rows = db.execute(
        select(Category.id, Category.name, func.sum(Transaction.amount))
        .join(Category, Category.id == Transaction.category_id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == tx_type,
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


def daily_series(db: Session, user_id: int, start: date, end: date) -> list[dict]:
    """Daily income/expense series for ranges up to 92 days; weekly buckets for longer ranges."""
    rows = db.execute(
        select(Transaction.date, Transaction.type, Transaction.amount).where(
            Transaction.user_id == user_id,
            Transaction.date >= start,
            Transaction.date <= end,
        )
    ).all()

    span_days = (end - start).days + 1
    if span_days <= 92:
        acc = defaultdict(lambda: {"income": ZERO, "expense": ZERO})
        for d, t, a in rows:
            acc[d][t] += D(a)
        out = []
        cur = start
        while cur <= end:
            v = acc[cur]
            out.append({
                "date": cur.isoformat(),
                "label": cur.strftime("%d %b"),
                "income": v["income"],
                "expense": v["expense"],
            })
            cur += timedelta(days=1)
        return out

    # Longer ranges: group by ISO week Monday to keep chart readable
    acc = defaultdict(lambda: {"income": ZERO, "expense": ZERO})
    for d, t, a in rows:
        week_start = d - timedelta(days=d.weekday())
        acc[week_start][t] += D(a)
    cur = start - timedelta(days=start.weekday())
    out = []
    while cur <= end:
        v = acc[cur]
        out.append({
            "date": cur.isoformat(),
            "label": cur.strftime("%d %b"),
            "income": v["income"],
            "expense": v["expense"],
        })
        cur += timedelta(days=7)
    return out


def payment_method_breakdown(db: Session, user_id: int, start: date, end: date) -> list[dict]:
    rows = db.execute(
        select(Transaction.payment_method, func.sum(Transaction.amount), func.count(Transaction.id))
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.date >= start,
            Transaction.date <= end,
        )
        .group_by(Transaction.payment_method)
    ).all()
    items = [{"method": r[0], "amount": D(r[1]), "count": int(r[2])} for r in rows]
    items.sort(key=lambda x: x["amount"], reverse=True)
    total = sum((i["amount"] for i in items), ZERO)
    for i in items:
        i["percent"] = float(round(i["amount"] * 100 / total, 1)) if total > 0 else 0.0
    return items


def build_analytics_overview(db: Session, user_id: int, start: date, end: date, months: int = 6) -> dict:
    inc, exp = totals(db, user_id, start, end)
    net = inc - exp
    rate = float(round(net * 100 / inc, 1)) if inc > 0 else None
    days = max(1, (end - start).days + 1)
    avg_daily = D(exp / days)

    tx_count = db.scalar(
        select(func.count(Transaction.id)).where(
            Transaction.user_id == user_id,
            Transaction.date >= start,
            Transaction.date <= end,
        )
    ) or 0

    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days - 1)
    _, prev_exp = totals(db, user_id, prev_start, prev_end)
    if prev_exp > ZERO:
        expense_change_pct = float(round((exp - prev_exp) * 100 / prev_exp, 1))
    else:
        expense_change_pct = None

    last_month = end.replace(day=1)
    raw_trend = monthly_series(db, user_id, add_months(last_month, -(months - 1)), last_month)
    monthly_trend = []
    for m in raw_trend:
        m_net = m["income"] - m["expense"]
        m_rate = float(round(m_net * 100 / m["income"], 1)) if m["income"] > ZERO else None
        monthly_trend.append({
            **m,
            "net_savings": m_net,
            "savings_rate": m_rate,
        })

    top_expenses = db.scalars(
        select(Transaction)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.date >= start,
            Transaction.date <= end,
        )
        .order_by(Transaction.amount.desc(), Transaction.date.desc())
        .limit(5)
    ).all()

    return {
        "period": {"start_date": start, "end_date": end},
        "total_income": inc,
        "total_expenses": exp,
        "net_savings": net,
        "savings_rate": rate,
        "avg_daily_spend": avg_daily,
        "transaction_count": int(tx_count),
        "prev_period_expenses": prev_exp,
        "expense_change_pct": expense_change_pct,
        "monthly_trend": monthly_trend,
        "daily_spending": daily_series(db, user_id, start, end),
        "category_breakdown": category_breakdown(db, user_id, start, end),
        "income_breakdown": category_breakdown_by_type(db, user_id, "income", start, end),
        "payment_methods": payment_method_breakdown(db, user_id, start, end),
        "top_expenses": top_expenses,
    }
