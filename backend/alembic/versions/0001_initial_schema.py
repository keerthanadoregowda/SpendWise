"""initial schema: users, categories, transactions, budgets, savings_goals, goal_contributions, notifications

Revision ID: 0001
Revises:
Create Date: 2026-11-29
"""
from alembic import op

from app.database import Base
import app.models  # noqa: F401

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # The initial schema is created from the model metadata (all 7 tables, constraints and
    # indexes). Later schema changes should be added as new, explicit revisions
    # (alembic revision --autogenerate -m "...").
    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind())
