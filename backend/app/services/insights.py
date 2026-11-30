"""Deterministic, rule-based smart financial insights generated from user data."""
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import SavingsGoal, Transaction
from app.services.budgets import budgets_for_month
from app.services.stats import D, ZERO, add_months, category_breakdown, month_bounds, totals


def generate_insights(db: Session, user_id: int, month_start: date) -> list[dict]:
    """Produce data-backed insights for the target calendar month."""
    start, end = month_bounds(month_start)
    prev_start, prev_end = month_bounds(add_months(month_start, -1))

    inc, exp = totals(db, user_id, start, end)
    _, prev_exp = totals(db, user_id, prev_start, prev_end)

    tx_total_all = db.scalar(select(func.count(Transaction.id)).where(Transaction.user_id == user_id)) or 0
    if tx_total_all == 0:
        return [{
            "id": "onboarding-empty",
            "category": "spending",
            "severity": "info",
            "title": "Add transactions to unlock smart insights",
            "message": "Record your income and expenses to see spending comparisons, savings rate coaching, and budget pace alerts.",
            "metric": None,
            "action_label": "Go to Transactions",
            "action_to": "/transactions",
        }]

    insights: list[dict] = []

    # 1. Month-over-month expense comparison
    if prev_exp > ZERO and exp > ZERO:
        pct_change = float(round((exp - prev_exp) * 100 / prev_exp, 1))
        if pct_change >= 15:
            insights.append({
                "id": "mom-spend-up",
                "category": "spending",
                "severity": "warning",
                "title": f"Spending is up {pct_change}% vs last month",
                "message": f"Expenses reached {exp} this month compared to {prev_exp} in {prev_start.strftime('%B %Y')}.",
                "metric": f"+{pct_change}%",
                "action_label": "Review analytics",
                "action_to": "/analytics",
            })
        elif pct_change <= -10:
            insights.append({
                "id": "mom-spend-down",
                "category": "spending",
                "severity": "positive",
                "title": f"Spending is down {abs(pct_change)}% vs last month",
                "message": f"Great discipline! You have spent {prev_exp - exp} less than in {prev_start.strftime('%B %Y')}.",
                "metric": f"{pct_change}%",
                "action_label": "View breakdown",
                "action_to": "/analytics",
            })

    # 2. Category spike & top spending category
    cur_cats = category_breakdown(db, user_id, start, end)
    prev_cats = {c["name"]: c["amount"] for c in category_breakdown(db, user_id, prev_start, prev_end)}

    if cur_cats:
        top = cur_cats[0]
        if top["percent"] >= 35:
            insights.append({
                "id": "top-category-share",
                "category": "spending",
                "severity": "info",
                "title": f"{top['name']} leads your spending ({top['percent']}%)",
                "message": f"You spent {top['amount']} on {top['name']}, accounting for {top['percent']}% of this month's expenses.",
                "metric": f"{top['percent']}%",
                "action_label": "Inspect transactions",
                "action_to": "/transactions",
            })

        biggest_spike = None
        for c in cur_cats:
            prev_amt = prev_cats.get(c["name"], ZERO)
            if prev_amt > ZERO and c["amount"] - prev_amt >= Decimal("500.00"):
                spike_pct = float(round((c["amount"] - prev_amt) * 100 / prev_amt, 1))
                if spike_pct >= 25 and (biggest_spike is None or spike_pct > biggest_spike[0]):
                    biggest_spike = (spike_pct, c["name"], c["amount"], prev_amt)
        if biggest_spike:
            sp_pct, sp_name, sp_cur, sp_prev = biggest_spike
            insights.append({
                "id": f"cat-spike-{sp_name.lower().replace(' ', '-')}",
                "category": "spending",
                "severity": "warning",
                "title": f"{sp_name} rose {sp_pct}% from last month",
                "message": f"{sp_name} increased from {sp_prev} last month to {sp_cur} this month.",
                "metric": f"+{sp_pct}%",
                "action_label": "Set a category budget",
                "action_to": "/budgets",
            })

    # 3. Savings rate evaluation
    if inc > ZERO:
        net = inc - exp
        rate = float(round(net * 100 / inc, 1))
        if rate >= 30:
            insights.append({
                "id": "savings-rate-strong",
                "category": "savings",
                "severity": "positive",
                "title": f"Strong savings rate of {rate}%",
                "message": f"You saved {net} out of {inc} earned in {start.strftime('%B %Y')}, exceeding the 30% benchmark.",
                "metric": f"{rate}%",
                "action_label": "Allocate to goals",
                "action_to": "/goals",
            })
        elif rate >= 10:
            insights.append({
                "id": "savings-rate-moderate",
                "category": "savings",
                "severity": "info",
                "title": f"Savings rate is {rate}% this month",
                "message": f"You saved {net} so far. Trimming discretionary expenses could push you toward a 30% savings target.",
                "metric": f"{rate}%",
                "action_label": "View budgets",
                "action_to": "/budgets",
            })
        else:
            insights.append({
                "id": "savings-rate-low",
                "category": "savings",
                "severity": "alert",
                "title": "Low or negative savings margin",
                "message": f"Expenses ({exp}) are consuming almost all or more than your income ({inc}) this month.",
                "metric": f"{rate}%",
                "action_label": "Review expenses",
                "action_to": "/transactions",
            })

    # 4. Budget health & pace check
    budgets = budgets_for_month(db, user_id, month_start)
    if budgets:
        exceeded = [b for b in budgets if b.status == "exceeded"]
        at_risk = [b for b in budgets if b.status in ("warning", "reached")]
        if exceeded:
            names = ", ".join(b.category_name for b in exceeded[:2])
            insights.append({
                "id": "budgets-exceeded",
                "category": "budget",
                "severity": "alert",
                "title": f"{len(exceeded)} budget{'s' if len(exceeded) > 1 else ''} exceeded",
                "message": f"Over limit in {names}. Pause non-essential spending in these categories for the rest of the month.",
                "metric": f"{len(exceeded)} over",
                "action_label": "Manage budgets",
                "action_to": "/budgets",
            })
        elif at_risk:
            names = ", ".join(b.category_name for b in at_risk[:2])
            insights.append({
                "id": "budgets-warning",
                "category": "budget",
                "severity": "warning",
                "title": f"{len(at_risk)} budget{'s' if len(at_risk) > 1 else ''} nearing limit",
                "message": f"Watch your spending in {names} — usage has crossed 80%.",
                "metric": f"{len(at_risk)} at risk",
                "action_label": "Check budgets",
                "action_to": "/budgets",
            })
        else:
            insights.append({
                "id": "budgets-healthy",
                "category": "budget",
                "severity": "positive",
                "title": "All monthly budgets are on track",
                "message": f"Every one of your {len(budgets)} active budgets for {start.strftime('%B %Y')} is under 80% usage.",
                "metric": "On track",
                "action_label": "View budgets",
                "action_to": "/budgets",
            })

    # 5. Weekend vs weekday spending pattern (last 60 days)
    today = date.today()
    window_start = today - timedelta(days=59)
    recent_rows = db.execute(
        select(Transaction.date, Transaction.amount).where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.date >= window_start,
            Transaction.date <= today,
        )
    ).all()
    if len(recent_rows) >= 6:
        wknd_sum, wknd_days = ZERO, set()
        wkdy_sum, wkdy_days = ZERO, set()
        for d, amt in recent_rows:
            if d.weekday() >= 5:
                wknd_sum += D(amt)
                wknd_days.add(d)
            else:
                wkdy_sum += D(amt)
                wkdy_days.add(d)
        if wknd_days and wkdy_days:
            wknd_avg = wknd_sum / len(wknd_days)
            wkdy_avg = wkdy_sum / len(wkdy_days)
            if wkdy_avg > ZERO and wknd_avg >= wkdy_avg * Decimal("1.35"):
                ratio = round(float(wknd_avg / wkdy_avg), 1)
                insights.append({
                    "id": "weekend-pattern",
                    "category": "pattern",
                    "severity": "info",
                    "title": f"Weekend spending is {ratio}x higher than weekdays",
                    "message": f"Over the last 60 days, your average active weekend spend day is {D(wknd_avg)} vs {D(wkdy_avg)} on weekdays.",
                    "metric": f"{ratio}x",
                    "action_label": "See spending trends",
                    "action_to": "/analytics",
                })

    # 6. Savings goals progress & deadline check
    goals = db.scalars(
        select(SavingsGoal).where(SavingsGoal.user_id == user_id).order_by(SavingsGoal.id)
    ).all()
    active_goals = [g for g in goals if not g.is_completed]
    for g in active_goals:
        pct = float(round(D(g.current_amount) * 100 / D(g.target_amount), 1))
        if pct >= 75:
            insights.append({
                "id": f"goal-close-{g.id}",
                "category": "goal",
                "severity": "positive",
                "title": f"Almost there: {g.name} is {pct}% funded",
                "message": f"Only {D(g.target_amount) - D(g.current_amount)} left to reach your target of {D(g.target_amount)}.",
                "metric": f"{pct}%",
                "action_label": "Open savings goals",
                "action_to": "/goals",
            })
            break
    for g in active_goals:
        if g.target_date:
            days_left = (g.target_date - today).days
            pct = float(round(D(g.current_amount) * 100 / D(g.target_amount), 1))
            if 0 <= days_left <= 30 and pct < 80:
                insights.append({
                    "id": f"goal-deadline-{g.id}",
                    "category": "goal",
                    "severity": "warning",
                    "title": f"{g.name} deadline is in {days_left} day{'s' if days_left != 1 else ''}",
                    "message": f"You are at {pct}% of your target. A boost of {D(g.target_amount) - D(g.current_amount)} will complete this goal on time.",
                    "metric": f"{days_left}d left",
                    "action_label": "Contribute now",
                    "action_to": "/goals",
                })
                break

    return insights
