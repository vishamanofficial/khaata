export interface UserProfile {
  id: string;
  name: string;
  email: string;
  baseCurrency: string;
  timezone: string;
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  emailVerified: boolean;
  onboardingCompleted: boolean;
  lastAccountId?: string;
  lastExpenseCategoryId?: string;
  lastIncomeCategoryId?: string;
}

export interface AccountDTO {
  id: string;
  name: string;
  type: 'cash' | 'bank' | 'savings' | 'credit_card' | 'wallet' | 'other';
  currency: string;
  openingBalance: string;
  currentBalance: string;
  icon: string;
  color: string;
  statementDay?: number | null;
  dueDay?: number | null;
  isArchived: boolean;
  createdAt: string;
}

export interface CategoryDTO {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  sortOrder: number;
  isDefault: boolean;
  isArchived: boolean;
}

export interface TransactionDTO {
  id: string;
  type: 'expense' | 'income' | 'transfer';
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  accountName?: string;
  toAccountName?: string | null;
  categoryName?: string;
  categoryColor?: string;
  originalAmount: string;
  originalCurrency: string;
  accountAmount: string;
  accountCurrency: string;
  toAccountAmount: string | null;
  toAccountCurrency: string | null;
  baseCurrency: string;
  exchangeRate: string;
  convertedAmount: string;
  exchangeRateProvider: string;
  exchangeRateTimestamp: string;
  isManualRate: boolean;
  date: string;
  description: string;
  notes: string;
  tags: string[];
  source: 'web' | 'quick_add' | 'offline_sync' | 'api';
  idempotencyKey?: string;
  receiptUrl?: string;
  pendingSync?: boolean;
  createdAt: string;
}

export interface RecurringDTO {
  id: string;
  name: string;
  type: 'expense' | 'income';
  amount: string;
  currency: string;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  nextDueDate: string;
  isSubscription: boolean;
  isActive: boolean;
  autoPost?: boolean;
}

export interface TemplateDTO {
  id: string;
  name: string;
  type: 'expense' | 'income';
  amount: string;
  currency: string;
  accountId: string;
  categoryId: string | null;
  description: string;
}

export interface DebtDTO {
  id: string;
  personName: string;
  direction: 'lent' | 'borrowed';
  amount: string;
  settledAmount?: string;
  remainingAmount?: string;
  currency: string;
  accountId: string | null;
  accountName: string | null;
  dueDate: string | null;
  notes: string;
  splitGroupId?: string | null;
  status: 'open' | 'settled';
  settledAt: string | null;
}

export interface GoalDTO {
  id: string;
  name: string;
  targetAmount: string;
  currentAmount: string;
  remaining: string;
  progress: number;
  suggestedMonthly: string | null;
  currency: string;
  targetDate: string | null;
  color: string;
}

export interface BudgetDTO {
  id: string;
  name: string;
  scope: 'overall' | 'category';
  categoryId: string | null;
  categoryName?: string | null;
  categoryColor?: string;
  period: 'weekly' | 'monthly' | 'custom';
  currency: string;
  originalCurrency?: string;
  limit: string;
  spent: string;
  remaining: string;
  utilization: number;
  isOverBudget: boolean;
  pacePct?: number;
  paceStatus?: 'on_track' | 'fast' | 'over';
  startDate?: string | null;
  endDate?: string | null;
}

export interface UpcomingBillDTO {
  id: string;
  name: string;
  amount: string;
  currency: string;
  dueDate: string;
  kind: 'recurring' | 'credit_card';
  isDueTodayOrPast: boolean;
  isSubscription?: boolean;
}

export interface DashboardAnalyticsDTO {
  baseCurrency: string;
  range: { preset: string; start: string; end: string };
  summary: {
    totalBalance: string;
    totalIncome: string;
    totalExpenses: string;
    netSavings: string;
    savingsRate: number;
    overallBudget: BudgetDTO | null;
    safeToSpend?: string;
    spentToday?: string;
    dailySafeToSpend?: string | null;
    daysLeftInMonth?: number;
    upcomingBills?: string;
    upcomingBillsCount?: number;
    upcomingBillsList?: UpcomingBillDTO[];
  };
  insights?: {
    expenseDeltaPct: number | null;
    incomeDeltaPct: number | null;
    prevExpense: string;
    prevIncome: string;
    topSpendDay: string | null;
  };
  charts: {
    monthlyHistory: Array<{ month: string; income: number; expense: number; savings: number }>;
    dailyTrends: Array<{ date: string; income: number; expense: number }>;
    categoryBreakdown: Array<{
      categoryId: string;
      name: string;
      color: string;
      amount: string;
      value: number;
      percentage: number;
    }>;
    accountDistribution: Array<{
      id: string;
      name: string;
      type: string;
      currency: string;
      balance: string;
      convertedBalance: string;
      value: number;
      color: string;
    }>;
  };
  budgets: BudgetDTO[];
  recentTransactions: TransactionDTO[];
}
