"""Pydantic request/response models. Money is Decimal (serialised as a decimal string in JSON)."""
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

TxType = Literal["income", "expense"]
PaymentMethod = Literal["Cash", "UPI", "Credit Card", "Debit Card", "Net Banking", "Other"]
BudgetStatus = Literal["ok", "warning", "reached", "exceeded"]
Money = Decimal


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth / users ----------
class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(min_length=1, max_length=100)

    @field_validator("full_name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be empty")
        return v


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class UserOut(ORM):
    id: int
    email: str
    full_name: str
    currency: str
    notify_budget: bool
    notify_insights: bool
    is_demo: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=100)
    currency: str | None = Field(default=None, pattern=r"^[A-Z]{3}$")
    notify_budget: bool | None = None
    notify_insights: bool | None = None


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=8, max_length=72)


# ---------- categories ----------
class CategoryOut(ORM):
    id: int
    name: str
    type: TxType


# ---------- transactions ----------
class TransactionIn(BaseModel):
    type: TxType
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    description: str = Field(min_length=1, max_length=200)
    category_id: int
    date: date
    payment_method: PaymentMethod = "Other"
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("description")
    @classmethod
    def _desc(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Description cannot be empty")
        return v


class TransactionOut(ORM):
    id: int
    type: TxType
    amount: Money
    description: str
    category_id: int
    category_name: str
    date: date
    payment_method: str
    notes: str | None


class TransactionPage(BaseModel):
    items: list[TransactionOut]
    total: int
    page: int
    page_size: int
    pages: int
    total_income: Money
    total_expense: Money


# ---------- budgets ----------
class BudgetIn(BaseModel):
    category_id: int | None = None  # None = overall monthly budget
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)


class BudgetOut(BaseModel):
    id: int
    category_id: int | None
    category_name: str
    month: str
    amount: Money
    spent: Money
    remaining: Money
    percent_used: float
    status: BudgetStatus


# ---------- dashboard ----------
class Period(BaseModel):
    start_date: date
    end_date: date


class CategoryAmount(BaseModel):
    category_id: int
    name: str
    amount: Money
    percent: float


class MonthPoint(BaseModel):
    month: str  # YYYY-MM
    label: str  # e.g. "Jun"
    income: Money
    expense: Money


class DashboardSummary(BaseModel):
    period: Period
    total_balance: Money      # lifetime: all income - all expenses
    total_income: Money       # selected period
    total_expenses: Money     # selected period
    net_savings: Money        # selected period: income - expenses
    savings_rate: float | None  # percent of period income saved; None if no income
    budget_month: str
    recent_transactions: list[TransactionOut]
    category_breakdown: list[CategoryAmount]
    monthly_trend: list[MonthPoint]
    budgets: list[BudgetOut]


# ---------- analytics ----------
class AnalyticsMonthPoint(BaseModel):
    month: str
    label: str
    income: Money
    expense: Money
    net_savings: Money
    savings_rate: float | None


class DailyPoint(BaseModel):
    date: str
    label: str
    income: Money
    expense: Money


class PaymentMethodAmount(BaseModel):
    method: str
    amount: Money
    count: int
    percent: float


class AnalyticsOverview(BaseModel):
    period: Period
    total_income: Money
    total_expenses: Money
    net_savings: Money
    savings_rate: float | None
    avg_daily_spend: Money
    transaction_count: int
    prev_period_expenses: Money
    expense_change_pct: float | None
    monthly_trend: list[AnalyticsMonthPoint]
    daily_spending: list[DailyPoint]
    category_breakdown: list[CategoryAmount]
    income_breakdown: list[CategoryAmount]
    payment_methods: list[PaymentMethodAmount]
    top_expenses: list[TransactionOut]


# ---------- savings goals ----------
class GoalIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=500)
    target_amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    target_date: date | None = None

    @field_validator("name")
    @classmethod
    def _goal_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Goal name cannot be empty")
        return v


class ContributionIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    note: str | None = Field(default=None, max_length=200)
    contributed_on: date | None = None


class ContributionOut(ORM):
    id: int
    goal_id: int
    amount: Money
    note: str | None
    contributed_on: date
    created_at: datetime


class GoalOut(BaseModel):
    id: int
    name: str
    description: str | None
    target_amount: Money
    current_amount: Money
    remaining_amount: Money
    percent_complete: float
    target_date: date | None
    is_completed: bool
    days_remaining: int | None
    contributions: list[ContributionOut]


# ---------- smart insights ----------
InsightCategory = Literal["spending", "budget", "savings", "goal", "pattern"]
InsightSeverity = Literal["positive", "info", "warning", "alert"]


class InsightOut(BaseModel):
    id: str
    category: InsightCategory
    severity: InsightSeverity
    title: str
    message: str
    metric: str | None = None
    action_label: str | None = None
    action_to: str | None = None


class InsightsResponse(BaseModel):
    month: str
    insights: list[InsightOut]


# ---------- notifications ----------
class NotificationOut(ORM):
    id: int
    type: str
    title: str
    message: str
    is_read: bool
    created_at: datetime


class NotificationListOut(BaseModel):
    items: list[NotificationOut]
    unread_count: int
