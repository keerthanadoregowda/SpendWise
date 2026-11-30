"""In-app notification generation with idempotent deduplication."""
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Notification, SavingsGoal, User
from app.services.budgets import budgets_for_month


def create_notification_if_new(
    db: Session,
    user_id: int,
    n_type: str,
    title: str,
    message: str,
    dedupe_key: str | None = None,
) -> Notification | None:
    if dedupe_key is not None:
        exists = db.scalar(
            select(Notification.id).where(
                Notification.user_id == user_id,
                Notification.dedupe_key == dedupe_key,
            )
        )
        if exists is not None:
            return None
    item = Notification(
        user_id=user_id,
        type=n_type,
        title=title,
        message=message,
        dedupe_key=dedupe_key,
    )
    db.add(item)
    return item


def sync_budget_notifications(db: Session, user: User, month_start: date) -> None:
    """Evaluate budgets for a month and emit deduplicated alerts if notify_budget is enabled."""
    if not user.notify_budget:
        return
    budgets = budgets_for_month(db, user.id, month_start)
    created = False
    for b in budgets:
        if b.status == "ok":
            continue
        dedupe_key = f"budget:{b.id}:{b.month}:{b.status}"
        if b.status == "exceeded":
            n_type = "budget_exceeded"
            title = f"Budget exceeded: {b.category_name}"
            message = f"You have spent {b.spent} out of your {b.amount} budget ({b.percent_used}%) for {b.month}."
        elif b.status == "reached":
            n_type = "budget_reached"
            title = f"Budget limit reached: {b.category_name}"
            message = f"You have reached 100% of your {b.amount} budget for {b.month}."
        else:
            n_type = "budget_warning"
            title = f"Budget nearing limit: {b.category_name}"
            message = f"You have used {b.percent_used}% ({b.spent} of {b.amount}) of your budget for {b.month}."
        if create_notification_if_new(db, user.id, n_type, title, message, dedupe_key) is not None:
            created = True
    if created:
        db.commit()


def notify_goal_completed(db: Session, user: User, goal: SavingsGoal) -> None:
    """Emit a celebratory notification when a savings goal reaches 100%."""
    create_notification_if_new(
        db,
        user.id,
        "goal_completed",
        f"Goal achieved: {goal.name}",
        f"Congratulations! You reached your savings target of {goal.target_amount} for {goal.name}.",
        dedupe_key=f"goal:{goal.id}:completed",
    )
