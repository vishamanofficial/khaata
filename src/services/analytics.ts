import { Account } from '@/models/Account';
import { Budget } from '@/models/Budget';
import { Category } from '@/models/Category';
import { Transaction } from '@/models/Transaction';
import { Recurring } from '@/models/Recurring';
import { IUser } from '@/models/User';
import { connectDB } from '@/lib/db';
import {
  addMoney,
  moneyPercentage,
  mulRate,
  roundMoney,
  subMoney,
  toDecimal,
  toNumber,
} from '@/lib/money';
import { getExchangeRate } from './currency';
import { serializeTransaction } from './ledger';

export type DatePreset =
  | 'today'
  | 'week'
  | 'month'
  | 'last_month'
  | '3months'
  | 'year'
  | 'custom';

export function resolveDateRange(
  preset: string | null,
  fromParam?: string | null,
  toParam?: string | null
): { start: Date; end: Date; preset: DatePreset } {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  if (preset === 'custom' && fromParam && toParam) {
    const s = new Date(fromParam);
    const e = new Date(toParam);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime())) {
      return { start: startOfDay(s), end: endOfDay(e), preset: 'custom' };
    }
  }

  switch (preset) {
    case 'today':
      return { start: startOfDay(now), end: endOfDay(now), preset: 'today' };
    case 'week': {
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1; // Monday start
      const mon = new Date(now);
      mon.setDate(now.getDate() - diff);
      return { start: startOfDay(mon), end: endOfDay(now), preset: 'week' };
    }
    case 'last_month': {
      const s = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      const e = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { start: s, end: e, preset: 'last_month' };
    }
    case '3months': {
      const s = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0);
      return { start: s, end: endOfDay(now), preset: '3months' };
    }
    case 'year': {
      const s = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      return { start: s, end: endOfDay(now), preset: 'year' };
    }
    case 'month':
    default: {
      const s = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      return { start: s, end: endOfDay(now), preset: 'month' };
    }
  }
}

export async function getBudgetProgress(user: IUser) {
  await connectDB();
  const base = user.baseCurrency;
  const budgets = await Budget.find({ userId: user._id, isArchived: false }).lean();
  const categories = await Category.find({ userId: user._id }).lean();
  const catMap = new Map(categories.map((c) => [c._id.toString(), c]));
  const now = new Date();

  const results = [];
  for (const b of budgets) {
    let start: Date;
    let end: Date;
    if (b.period === 'weekly') {
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1;
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff, 0, 0, 0, 0);
      end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
    } else if (b.period === 'custom' && b.startDate && b.endDate) {
      start = new Date(b.startDate);
      end = new Date(b.endDate);
    } else {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    }

    const query: Record<string, unknown> = {
      userId: user._id,
      type: 'expense',
      date: { $gte: start, $lte: end },
    };
    if (b.scope === 'category' && b.categoryId) {
      query.categoryId = b.categoryId;
    }

    const txs = await Transaction.find(query).lean();
    let spent = '0.00';
    for (const tx of txs) {
      spent = addMoney(spent, tx.convertedAmount.toString(), base);
    }

    let limitInBase = roundMoney(b.amount.toString(), base);
    if (b.currency !== base) {
      const rateInfo = await getExchangeRate(b.currency, base);
      limitInBase = mulRate(b.amount.toString(), rateInfo.rate, base);
    }

    const remaining = subMoney(limitInBase, spent, base);
    const utilization = moneyPercentage(spent, limitInBase);
    const isOverBudget = toDecimal(spent).gt(toDecimal(limitInBase));
    const totalMs = Math.max(1, end.getTime() - start.getTime());
    const elapsedMs = Math.min(totalMs, Math.max(0, now.getTime() - start.getTime()));
    const pacePct = Math.round((elapsedMs / totalMs) * 100);
    const paceStatus: 'on_track' | 'fast' | 'over' = isOverBudget
      ? 'over'
      : utilization > pacePct + 15
      ? 'fast'
      : 'on_track';
    const cat = b.categoryId ? catMap.get(b.categoryId.toString()) : undefined;

    results.push({
      id: b._id.toString(),
      name: b.name,
      scope: b.scope,
      categoryId: b.categoryId?.toString() || null,
      categoryName: cat?.name || null,
      categoryColor: cat?.color || '#3E8E7E',
      period: b.period,
      currency: base,
      originalCurrency: b.currency,
      limit: limitInBase,
      spent,
      remaining,
      utilization,
      isOverBudget,
      pacePct,
      paceStatus,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    });
  }

  return results;
}

export async function getDashboardAnalytics(
  user: IUser,
  preset: string | null,
  fromParam?: string | null,
  toParam?: string | null
) {
  await connectDB();
  const base = user.baseCurrency;
  const { start, end, preset: resolvedPreset } = resolveDateRange(preset, fromParam, toParam);

  const now = new Date();
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  const next7End = new Date(now);
  next7End.setDate(next7End.getDate() + 7);

  const [accounts, categories, periodTxs, recentTxs, yearTxs, budgets, prevMonthTxs, dueRecurring] = await Promise.all([
    Account.find({ userId: user._id, isArchived: false }).sort({ createdAt: 1 }).lean(),
    Category.find({ userId: user._id }).lean(),
    Transaction.find({ userId: user._id, date: { $gte: start, $lte: end } }).sort({ date: -1 }).lean(),
    Transaction.find({ userId: user._id }).sort({ date: -1, createdAt: -1 }).limit(8).lean(),
    Transaction.find({
      userId: user._id,
      date: {
        $gte: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1, 0, 0, 0, 0),
        $lte: new Date(),
      },
    }).lean(),
    getBudgetProgress(user),
    Transaction.find({ userId: user._id, date: { $gte: prevMonthStart, $lte: prevMonthEnd } }).lean(),
    Recurring.find({ userId: user._id, isActive: true, type: 'expense', nextDueDate: { $lte: next7End } }).lean(),
  ]);

  const catMap = new Map(categories.map((c) => [c._id.toString(), c]));
  const accMap = new Map(accounts.map((a) => [a._id.toString(), a]));

  // Total balance across all active accounts converted to user's base currency
  let totalBalance = '0.00';
  const accountDistribution = [];
  for (const acc of accounts) {
    const rawBal = roundMoney(acc.currentBalance.toString(), acc.currency);
    let converted = rawBal;
    if (acc.currency !== base) {
      try {
        const rateInfo = await getExchangeRate(acc.currency, base);
        converted = mulRate(rawBal, rateInfo.rate, base);
      } catch {
        converted = rawBal;
      }
    }
    totalBalance = addMoney(totalBalance, converted, base);
    accountDistribution.push({
      id: acc._id.toString(),
      name: acc.name,
      type: acc.type,
      currency: acc.currency,
      balance: rawBal,
      convertedBalance: converted,
      value: Math.max(0, toNumber(converted)),
      color: acc.color || '#0F172A',
    });
  }

  // Period income / expense (transfers strictly excluded!)
  let totalIncome = '0.00';
  let totalExpenses = '0.00';
  const catExpenseTotals = new Map<string, string>();
  const dailyTotals = new Map<string, { date: string; income: string; expense: string }>();

  for (const tx of periodTxs) {
    if (tx.type === 'transfer') continue;
    const amt = tx.convertedAmount.toString();
    const dayKey = new Date(tx.date).toISOString().slice(0, 10);
    const entry = dailyTotals.get(dayKey) || { date: dayKey, income: '0.00', expense: '0.00' };

    if (tx.type === 'income') {
      totalIncome = addMoney(totalIncome, amt, base);
      entry.income = addMoney(entry.income, amt, base);
    } else if (tx.type === 'expense') {
      totalExpenses = addMoney(totalExpenses, amt, base);
      entry.expense = addMoney(entry.expense, amt, base);
      const cid = tx.categoryId?.toString() || 'uncategorized';
      catExpenseTotals.set(cid, addMoney(catExpenseTotals.get(cid) || '0.00', amt, base));
    }
    dailyTotals.set(dayKey, entry);
  }

  const netSavings = subMoney(totalIncome, totalExpenses, base);
  const savingsRate = moneyPercentage(
    toDecimal(netSavings).gt(0) ? netSavings : '0',
    totalIncome
  );

  // Category-wise breakdown
  const categoryBreakdown = Array.from(catExpenseTotals.entries())
    .map(([cid, total]) => {
      const cat = catMap.get(cid);
      return {
        categoryId: cid,
        name: cat?.name || 'Uncategorized',
        color: cat?.color || '#64748B',
        amount: total,
        value: toNumber(total),
        percentage: moneyPercentage(total, totalExpenses),
      };
    })
    .sort((a, b) => b.value - a.value);

  // Monthly history (last 6 months)
  const monthlyMap = new Map<string, { month: string; income: string; expense: string; savings: string }>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short' });
    monthlyMap.set(key, { month: label, income: '0.00', expense: '0.00', savings: '0.00' });
  }
  for (const tx of yearTxs) {
    if (tx.type === 'transfer') continue;
    const d = new Date(tx.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const m = monthlyMap.get(key);
    if (!m) continue;
    if (tx.type === 'income') m.income = addMoney(m.income, tx.convertedAmount.toString(), base);
    if (tx.type === 'expense') m.expense = addMoney(m.expense, tx.convertedAmount.toString(), base);
  }
  const monthlyHistory = Array.from(monthlyMap.values()).map((m) => ({
    month: m.month,
    income: toNumber(m.income),
    expense: toNumber(m.expense),
    savings: toNumber(subMoney(m.income, m.expense, base)),
  }));

  const dailyTrends = Array.from(dailyTotals.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date.slice(5), // MM-DD
      income: toNumber(d.income),
      expense: toNumber(d.expense),
    }));

  const enrichedRecent = recentTxs.map((tx) => {
    const s = serializeTransaction(tx);
    return {
      ...s,
      categoryName: s.categoryId ? catMap.get(s.categoryId)?.name || 'Other' : tx.type === 'transfer' ? 'Transfer' : 'Uncategorized',
      categoryColor: s.categoryId ? catMap.get(s.categoryId)?.color || '#64748B' : '#3B82F6',
      accountName: accMap.get(s.accountId)?.name || 'Account',
      toAccountName: s.toAccountId ? accMap.get(s.toAccountId)?.name || 'Account' : null,
    };
  });

  const overallBudget = budgets.find((b) => b.scope === 'overall') || null;

  // Month-over-month deltas & plain-English insights
  let prevExpense = '0.00';
  let prevIncome = '0.00';
  for (const tx of prevMonthTxs) {
    if (tx.type === 'expense') prevExpense = addMoney(prevExpense, tx.convertedAmount.toString(), base);
    if (tx.type === 'income') prevIncome = addMoney(prevIncome, tx.convertedAmount.toString(), base);
  }
  const expenseDeltaPct =
    toDecimal(prevExpense).gt(0)
      ? Math.round(
          toDecimal(totalExpenses)
            .minus(toDecimal(prevExpense))
            .div(toDecimal(prevExpense))
            .times(100)
            .toNumber()
        )
      : null;
  const incomeDeltaPct =
    toDecimal(prevIncome).gt(0)
      ? Math.round(
          toDecimal(totalIncome)
            .minus(toDecimal(prevIncome))
            .div(toDecimal(prevIncome))
            .times(100)
            .toNumber()
        )
      : null;

  // Top spend day of week
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const weekdayTotals = new Map<number, string>();
  for (const tx of periodTxs) {
    if (tx.type !== 'expense') continue;
    const wd = new Date(tx.date).getDay();
    weekdayTotals.set(wd, addMoney(weekdayTotals.get(wd) || '0.00', tx.convertedAmount.toString(), base));
  }
  let topSpendDay: string | null = null;
  let topSpendVal = toDecimal(0);
  for (const [wd, val] of weekdayTotals.entries()) {
    if (toDecimal(val).gt(topSpendVal)) {
      topSpendVal = toDecimal(val);
      topSpendDay = weekdayNames[wd];
    }
  }

  // Safe-to-Spend = totalBalance - upcoming recurring bills (next 7 days)
  let upcomingBills = '0.00';
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const upcomingBillsList: Array<{
    id: string;
    name: string;
    amount: string;
    currency: string;
    dueDate: string;
    kind: 'recurring' | 'credit_card';
    isDueTodayOrPast: boolean;
    isSubscription?: boolean;
  }> = [];

  for (const r of dueRecurring) {
    const amt = roundMoney(r.amount.toString(), r.currency);
    upcomingBills = addMoney(upcomingBills, amt, base);
    const dd = new Date(r.nextDueDate);
    upcomingBillsList.push({
      id: r._id.toString(),
      name: r.name,
      amount: amt,
      currency: r.currency,
      dueDate: dd.toISOString(),
      kind: 'recurring',
      isDueTodayOrPast: dd <= todayEnd,
      isSubscription: Boolean(r.isSubscription),
    });
  }

  // Also surface credit cards with dueDay falling in the next 7 days
  for (const acc of accounts) {
    if (acc.type !== 'credit_card' || !acc.dueDay) continue;
    const dueCandidate = new Date(now.getFullYear(), now.getMonth(), acc.dueDay, 23, 59, 59, 999);
    if (dueCandidate < new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)) {
      dueCandidate.setMonth(dueCandidate.getMonth() + 1);
    }
    if (dueCandidate <= next7End) {
      const owed = toDecimal(acc.currentBalance.toString()).lt(0)
        ? toDecimal(acc.currentBalance.toString()).abs().toFixed(2)
        : '0.00';
      upcomingBillsList.push({
        id: acc._id.toString(),
        name: `${acc.name} Bill Due`,
        amount: owed,
        currency: acc.currency,
        dueDate: dueCandidate.toISOString(),
        kind: 'credit_card',
        isDueTodayOrPast: dueCandidate <= todayEnd,
      });
    }
  }
  upcomingBillsList.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // Spent today
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  let spentToday = '0.00';
  for (const tx of periodTxs) {
    if (tx.type !== 'expense') continue;
    const txDate = new Date(tx.date);
    if (txDate >= todayStart && txDate <= todayEnd) {
      spentToday = addMoney(spentToday, tx.convertedAmount.toString(), base);
    }
  }

  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeftInMonth = Math.max(1, lastDayOfMonth - now.getDate() + 1);
  const dailySafeToSpend = overallBudget
    ? toDecimal(overallBudget.remaining).gt(0)
      ? toDecimal(overallBudget.remaining).div(daysLeftInMonth).toFixed(2)
      : '0.00'
    : null;

  const safeToSpend = subMoney(totalBalance, upcomingBills, base);

  return {
    baseCurrency: base,
    range: { preset: resolvedPreset, start: start.toISOString(), end: end.toISOString() },
    summary: {
      totalBalance,
      totalIncome,
      totalExpenses,
      netSavings,
      savingsRate,
      overallBudget,
      safeToSpend,
      spentToday,
      dailySafeToSpend,
      daysLeftInMonth,
      upcomingBills,
      upcomingBillsCount: upcomingBillsList.length,
      upcomingBillsList,
    },
    insights: {
      expenseDeltaPct,
      incomeDeltaPct,
      prevExpense,
      prevIncome,
      topSpendDay,
    },
    charts: {
      monthlyHistory,
      dailyTrends,
      categoryBreakdown,
      accountDistribution,
    },
    budgets,
    recentTransactions: enrichedRecent,
  };
}
