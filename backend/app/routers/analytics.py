from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.routers.dashboard import resolve_range
from app.schemas import AnalyticsOverview
from app.services.analytics import build_analytics_overview

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/overview", response_model=AnalyticsOverview)
def analytics_overview(
    start_date: date | None = None,
    end_date: date | None = None,
    months: int = Query(6, ge=3, le=12),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    start, end = resolve_range(start_date, end_date)
    return build_analytics_overview(db, user.id, start, end, months=months)
