from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Budget, Category, User
from app.schemas import BudgetIn, BudgetOut
from app.services.budgets import budget_out, spent_map
from app.services.notifications import sync_budget_notifications

router = APIRouter(prefix="/budgets", tags=["budgets"])

MONTH_RE = r"^\d{4}-(0[1-9]|1[0-2])$"


def _month_start(s: str) -> date:
    y, m = s.split("-")
    return date(int(y), int(m), 1)


def _get_owned(db: Session, user: User, budget_id: int) -> Budget:
    b = db.scalar(select(Budget).where(Budget.id == budget_id, Budget.user_id == user.id))
    if b is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Budget not found")
    return b


def _check_payload(db: Session, user: User, payload: BudgetIn, exclude_id: int | None = None) -> date:
    if payload.category_id is not None:
        cat = db.get(Category, payload.category_id)
        if cat is None or cat.type != "expense":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Budgets can only be set for expense categories")
    month = _month_start(payload.month)
    stmt = select(Budget).where(Budget.user_id == user.id, Budget.month == month)
    stmt = stmt.where(Budget.category_id.is_(None) if payload.category_id is None else Budget.category_id == payload.category_id)
    if exclude_id is not None:
        stmt = stmt.where(Budget.id != exclude_id)
    if db.scalar(stmt):
        raise HTTPException(status.HTTP_409_CONFLICT, "A budget for this category and month already exists")
    return month


@router.get("", response_model=list[BudgetOut])
def list_budgets(
    month: str | None = Query(None, pattern=MONTH_RE),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = select(Budget).where(Budget.user_id == user.id)
    if month:
        stmt = stmt.where(Budget.month == _month_start(month))
    rows = db.scalars(stmt.order_by(Budget.month.desc(), Budget.id)).all()
    cache: dict[date, dict] = {}
    out = []
    for b in rows:
        if b.month not in cache:
            cache[b.month] = spent_map(db, user.id, b.month)
        out.append(budget_out(b, cache[b.month]))
    out.sort(key=lambda x: (x.month, x.category_id is not None, -x.percent_used), reverse=False)
    return out


@router.post("", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
def create_budget(payload: BudgetIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    month = _check_payload(db, user, payload)
    b = Budget(user_id=user.id, category_id=payload.category_id, month=month, amount=payload.amount)
    db.add(b)
    db.commit()
    db.refresh(b)
    sync_budget_notifications(db, user, month)
    return budget_out(b, spent_map(db, user.id, month))


@router.put("/{budget_id}", response_model=BudgetOut)
def update_budget(budget_id: int, payload: BudgetIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    b = _get_owned(db, user, budget_id)
    month = _check_payload(db, user, payload, exclude_id=b.id)
    b.category_id, b.month, b.amount = payload.category_id, month, payload.amount
    db.commit()
    db.refresh(b)
    sync_budget_notifications(db, user, month)
    return budget_out(b, spent_map(db, user.id, month))


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(budget_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    b = _get_owned(db, user, budget_id)
    db.delete(b)
    db.commit()
