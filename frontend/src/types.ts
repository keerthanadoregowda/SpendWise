export type TxType = 'income' | 'expense';
export type BudgetStatus = 'ok' | 'warning' | 'reached' | 'exceeded';
export const PAYMENT_METHODS = ['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Other'] as const;

// NOTE: the API sends money as decimal strings (e.g. "1234.50"); convert with num() only for display.
export interface User {
  id: number; email: string; full_name: string; currency: string;
  notify_budget: boolean; notify_insights: boolean; is_demo: boolean;
}
export interface Category { id: number; name: string; type: TxType }
export interface Transaction {
  id: number; type: TxType; amount: string; description: string; category_id: number;
  category_name: string; date: string; payment_method: string; notes: string | null;
}
export interface TransactionInput {
  type: TxType; amount: string; description: string; category_id: number;
  date: string; payment_method: string; notes: string | null;
}
export interface TxPage {
  items: Transaction[]; total: number; page: number; page_size: number; pages: number;
  total_income: string; total_expense: string;
}
export interface Budget {
  id: number; category_id: number | null; category_name: string; month: string;
  amount: string; spent: string; remaining: string; percent_used: number; status: BudgetStatus;
}
export interface CategoryAmount { category_id: number; name: string; amount: string; percent: number }
export interface MonthPoint { month: string; label: string; income: string; expense: string }
export interface Summary {
  period: { start_date: string; end_date: string };
  total_balance: string; total_income: string; total_expenses: string; net_savings: string;
  savings_rate: number | null; budget_month: string;
  recent_transactions: Transaction[]; category_breakdown: CategoryAmount[];
  monthly_trend: MonthPoint[]; budgets: Budget[];
}

export interface AnalyticsMonthPoint {
  month: string; label: string; income: string; expense: string;
  net_savings: string; savings_rate: number | null;
}
export interface DailyPoint { date: string; label: string; income: string; expense: string }
export interface PaymentMethodAmount { method: string; amount: string; count: number; percent: number }
export interface AnalyticsOverview {
  period: { start_date: string; end_date: string };
  total_income: string; total_expenses: string; net_savings: string;
  savings_rate: number | null; avg_daily_spend: string; transaction_count: number;
  prev_period_expenses: string; expense_change_pct: number | null;
  monthly_trend: AnalyticsMonthPoint[];
  daily_spending: DailyPoint[];
  category_breakdown: CategoryAmount[];
  income_breakdown: CategoryAmount[];
  payment_methods: PaymentMethodAmount[];
  top_expenses: Transaction[];
}

export interface GoalContribution {
  id: number; goal_id: number; amount: string; note: string | null;
  contributed_on: string; created_at: string;
}
export interface SavingsGoal {
  id: number; name: string; description: string | null;
  target_amount: string; current_amount: string; remaining_amount: string;
  percent_complete: number; target_date: string | null;
  is_completed: boolean; days_remaining: number | null;
  contributions: GoalContribution[];
}

export type InsightCategory = 'spending' | 'budget' | 'savings' | 'goal' | 'pattern';
export type InsightSeverity = 'positive' | 'info' | 'warning' | 'alert';
export interface Insight {
  id: string; category: InsightCategory; severity: InsightSeverity;
  title: string; message: string; metric: string | null;
  action_label: string | null; action_to: string | null;
}
export interface InsightsResponse { month: string; insights: Insight[] }

export interface AppNotification {
  id: number; type: string; title: string; message: string;
  is_read: boolean; created_at: string;
}
export interface NotificationList { items: AppNotification[]; unread_count: number }
