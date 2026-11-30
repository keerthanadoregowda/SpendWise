from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import GoalContribution, SavingsGoal, User
from app.schemas import ContributionIn, ContributionOut, GoalIn, GoalOut
from app.services.notifications import notify_goal_completed
from app.services.stats import D, ZERO

router = APIRouter(prefix="/goals", tags=["goals"])


def _get_owned_goal(db: Session, user: User, goal_id: int) -> SavingsGoal:
    goal = db.scalar(select(SavingsGoal).where(SavingsGoal.id == goal_id, SavingsGoal.user_id == user.id))
    if goal is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Savings goal not found")
    return goal


def _goal_out(goal: SavingsGoal) -> GoalOut:
    target = D(goal.target_amount)
    current = D(goal.current_amount)
    remaining = max(ZERO, target - current)
    pct = float(round(min(Decimal("100.0"), current * 100 / target), 1)) if target > ZERO else 0.0
    days_remaining = (goal.target_date - date.today()).days if goal.target_date else None
    return GoalOut(
        id=goal.id,
        name=goal.name,
        description=goal.description,
        target_amount=target,
        current_amount=current,
        remaining_amount=remaining,
        percent_complete=pct,
        target_date=goal.target_date,
        is_completed=goal.is_completed,
        days_remaining=days_remaining,
        contributions=[ContributionOut.model_validate(c) for c in goal.contributions],
    )


def _recalculate_goal(db: Session, goal: SavingsGoal) -> None:
    total = db.scalar(
        select(func.coalesce(func.sum(GoalContribution.amount), 0)).where(GoalContribution.goal_id == goal.id)
    )
    goal.current_amount = D(total)
    goal.is_completed = goal.current_amount >= D(goal.target_amount)


@router.get("", response_model=list[GoalOut])
def list_goals(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(
        select(SavingsGoal)
        .where(SavingsGoal.user_id == user.id)
        .order_by(SavingsGoal.is_completed.asc(), SavingsGoal.target_date.asc().nulls_last(), SavingsGoal.id.desc())
    ).all()
    return [_goal_out(g) for g in rows]


@router.post("", response_model=GoalOut, status_code=status.HTTP_201_CREATED)
def create_goal(payload: GoalIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    goal = SavingsGoal(
        user_id=user.id,
        name=payload.name,
        description=payload.description.strip() if payload.description else None,
        target_amount=payload.target_amount,
        current_amount=ZERO,
        target_date=payload.target_date,
        is_completed=False,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _goal_out(goal)


@router.get("/{goal_id}", response_model=GoalOut)
def get_goal(goal_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _goal_out(_get_owned_goal(db, user, goal_id))


@router.put("/{goal_id}", response_model=GoalOut)
def update_goal(goal_id: int, payload: GoalIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    goal = _get_owned_goal(db, user, goal_id)
    was_completed = goal.is_completed
    goal.name = payload.name
    goal.description = payload.description.strip() if payload.description else None
    goal.target_amount = payload.target_amount
    goal.target_date = payload.target_date
    goal.is_completed = D(goal.current_amount) >= D(goal.target_amount)
    if not was_completed and goal.is_completed:
        notify_goal_completed(db, user, goal)
    db.commit()
    db.refresh(goal)
    return _goal_out(goal)


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(goal_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    goal = _get_owned_goal(db, user, goal_id)
    db.delete(goal)
    db.commit()


@router.post("/{goal_id}/contributions", response_model=GoalOut, status_code=status.HTTP_201_CREATED)
def add_contribution(
    goal_id: int,
    payload: ContributionIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    goal = _get_owned_goal(db, user, goal_id)
    was_completed = goal.is_completed
    contrib = GoalContribution(
        goal_id=goal.id,
        user_id=user.id,
        amount=payload.amount,
        note=payload.note.strip() if payload.note else None,
        contributed_on=payload.contributed_on or date.today(),
    )
    db.add(contrib)
    db.flush()
    _recalculate_goal(db, goal)
    if not was_completed and goal.is_completed:
        notify_goal_completed(db, user, goal)
    db.commit()
    db.refresh(goal)
    return _goal_out(goal)


@router.delete("/{goal_id}/contributions/{contribution_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contribution(
    goal_id: int,
    contribution_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    goal = _get_owned_goal(db, user, goal_id)
    contrib = db.scalar(
        select(GoalContribution).where(
            GoalContribution.id == contribution_id,
            GoalContribution.goal_id == goal.id,
            GoalContribution.user_id == user.id,
        )
    )
    if contrib is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Contribution not found")
    db.delete(contrib)
    db.flush()
    _recalculate_goal(db, goal)
    db.commit()
