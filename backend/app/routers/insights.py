from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.routers.budgets import MONTH_RE, _month_start
from app.schemas import InsightsResponse
from app.services.insights import generate_insights

router = APIRouter(prefix="/insights", tags=["insights"])


@router.get("", response_model=InsightsResponse)
def list_insights(
    month: str | None = Query(None, pattern=MONTH_RE),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    target_month = _month_start(month) if month else date.today().replace(day=1)
    items = generate_insights(db, user.id, target_month)
    return InsightsResponse(
        month=f"{target_month.year}-{target_month.month:02d}",
        insights=items,
    )
