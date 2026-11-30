import csv
import io
import math
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Category, Transaction, User
from app.schemas import TransactionIn, TransactionOut, TransactionPage
from app.services.notifications import sync_budget_notifications
from app.services.stats import D

router = APIRouter(prefix="/transactions", tags=["transactions"])


def build_conditions(user_id: int, q, type_, category_id, start_date, end_date) -> list:
    conds = [Transaction.user_id == user_id]
    if q:
        conds.append(
            Transaction.description.icontains(q, autoescape=True)
            | Transaction.notes.icontains(q, autoescape=True)
        )
    if type_:
        conds.append(Transaction.type == type_)
    if category_id:
        conds.append(Transaction.category_id == category_id)
    if start_date:
        conds.append(Transaction.date >= start_date)
    if end_date:
        conds.append(Transaction.date <= end_date)
    return conds


def _validate_category(db: Session, tx_type: str, category_id: int) -> None:
    cat = db.get(Category, category_id)
    if cat is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown category")
    if cat.type != tx_type:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"Category '{cat.name}' is an {cat.type} category and cannot be used for an {tx_type}",
        )


def _get_owned(db: Session, user: User, tx_id: int) -> Transaction:
    tx = db.scalar(select(Transaction).where(Transaction.id == tx_id, Transaction.user_id == user.id))
    if tx is None:  # 404 (not 403) so other users' ids are not revealed
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transaction not found")
    return tx


@router.get("", response_model=TransactionPage)
def list_transactions(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    q: str | None = Query(None, max_length=100),
    type: Literal["income", "expense"] | None = None,
    category_id: int | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    sort_by: Literal["date", "amount"] = "date",
    sort_dir: Literal["asc", "desc"] = "desc",
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    conds = build_conditions(user.id, q, type, category_id, start_date, end_date)
    total = db.scalar(select(func.count(Transaction.id)).where(*conds)) or 0
    sums = dict(
        db.execute(
            select(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0))
            .where(*conds).group_by(Transaction.type)
        ).all()
    )
    col = Transaction.amount if sort_by == "amount" else Transaction.date
    order = col.asc() if sort_dir == "asc" else col.desc()
    rows = db.scalars(
        select(Transaction).where(*conds)
        .order_by(order, Transaction.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return TransactionPage(
        items=rows, total=total, page=page, page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
        total_income=D(sums.get("income")), total_expense=D(sums.get("expense")),
    )


def _csv_safe(val: str | None) -> str:
    if not val:
        return ""
    if val[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{val}"
    return val


@router.get("/export")
def export_transactions_csv(
    q: str | None = Query(None, max_length=100),
    type: Literal["income", "expense"] | None = None,
    category_id: int | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    sort_by: Literal["date", "amount"] = "date",
    sort_dir: Literal["asc", "desc"] = "desc",
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    conds = build_conditions(user.id, q, type, category_id, start_date, end_date)
    col = Transaction.amount if sort_by == "amount" else Transaction.date
    order = col.asc() if sort_dir == "asc" else col.desc()
    rows = db.scalars(select(Transaction).where(*conds).order_by(order, Transaction.id.desc())).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Date", "Type", "Description", "Category", "Payment Method", "Amount", "Notes"])
    for t in rows:
        writer.writerow([
            t.date.isoformat(),
            t.type,
            _csv_safe(t.description),
            _csv_safe(t.category_name),
            _csv_safe(t.payment_method),
            f"{t.amount:.2f}",
            _csv_safe(t.notes),
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="spendwise-transactions.csv"'},
    )


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(payload: TransactionIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _validate_category(db, payload.type, payload.category_id)
    tx = Transaction(user_id=user.id, **payload.model_dump())
    db.add(tx)
    db.commit()
    db.refresh(tx)
    if tx.type == "expense":
        sync_budget_notifications(db, user, tx.date.replace(day=1))
    return tx


@router.get("/{tx_id}", response_model=TransactionOut)
def get_transaction(tx_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _get_owned(db, user, tx_id)


@router.put("/{tx_id}", response_model=TransactionOut)
def update_transaction(tx_id: int, payload: TransactionIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    tx = _get_owned(db, user, tx_id)
    _validate_category(db, payload.type, payload.category_id)
    for k, v in payload.model_dump().items():
        setattr(tx, k, v)
    db.commit()
    db.refresh(tx)
    if tx.type == "expense":
        sync_budget_notifications(db, user, tx.date.replace(day=1))
    return tx


@router.delete("/{tx_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(tx_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    tx = _get_owned(db, user, tx_id)
    db.delete(tx)
    db.commit()
