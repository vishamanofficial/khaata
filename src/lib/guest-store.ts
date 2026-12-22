import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from './defaults';
import {
  addMoney,
  moneyPercentage,
  negateMoney,
  roundMoney,
  subMoney,
  toDecimal,
  toNumber,
} from './money';
import type {
  AccountDTO,
  BudgetDTO,
  CategoryDTO,
  DashboardAnalyticsDTO,
  TransactionDTO,
  UserProfile,
} from './types';

const GUEST_FLAG_KEY = 'khaata_guest_mode';
const GUEST_DATA_KEY = 'khaata_guest_v1';

interface GuestData {
  user: UserProfile;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  transactions: TransactionDTO[];
  budgets: Array<{
    id: string;
    name: string;
    scope: 'overall' | 'category';
    categoryId: string | null;
    period: 'weekly' | 'monthly' | 'custom';
    amount: string;
    currency: string;
    startDate?: string | null;
    endDate?: string | null;
    isArchived: boolean;
  }>;
}

function genId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 24);
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

export function isGuestMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(GUEST_FLAG_KEY) === 'true';
  } catch {
    return false;
  }
}

function createSeedGuestData(): GuestData {
  const now = new Date().toISOString();
  const mainAccountId = genId();
  const categories: CategoryDTO[] = [
    ...DEFAULT_EXPENSE_CATEGORIES,
    ...DEFAULT_INCOME_CATEGORIES,
  ].map((c) => ({
    id: genId(),
    name: c.name,
    type: c.type,
    icon: c.icon,
    color: c.color,
    sortOrder: c.sortOrder,
    isDefault: true,
    isArchived: false,
  }));

  const firstExpCat = categories.find((c) => c.type === 'expense');
  const firstIncCat = categories.find((c) => c.type === 'income');

  return {
    user: {
      id: 'local-guest',
      name: 'Guest',
      email: 'Stored on this device',
      baseCurrency: 'INR',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      dateFormat: 'DD/MM/YYYY',
      emailVerified: true,
      onboardingCompleted: true,
      lastAccountId: mainAccountId,
      lastExpenseCategoryId: firstExpCat?.id,
      lastIncomeCategoryId: firstIncCat?.id,
    },
    accounts: [
      {
        id: mainAccountId,
        name: 'Main Wallet',
        type: 'cash',
        currency: 'INR',
        openingBalance: '0.00',
        currentBalance: '0.00',
        icon: 'wallet',
        color: '#1D1D1F',
        isArchived: false,
        createdAt: now,
      },
    ],
    categories,
    transactions: [],
    budgets: [],
  };
}

function readData(): GuestData {
  try {
    const raw = window.localStorage.getItem(GUEST_DATA_KEY);
    if (raw) {
      return JSON.parse(raw) as GuestData;
    }
  } catch {
    // ignore corrupt cache and seed fresh
  }
  const fresh = createSeedGuestData();
  writeData(fresh);
  return fresh;
}

function writeData(data: GuestData): void {
  try {
    window.localStorage.setItem(GUEST_DATA_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function enableGuestMode(): UserProfile {
  window.localStorage.setItem(GUEST_FLAG_KEY, 'true');
  const data = readData();
  return data.user;
}

export function disableGuestMode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_FLAG_KEY);
  } catch {
    // ignore
  }
}

export function clearGuestData(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_DATA_KEY);
    window.localStorage.removeItem(GUEST_FLAG_KEY);
  } catch {
    // ignore
  }
}

function adjustBalance(data: GuestData, accountId: string, delta: string) {
  const acc = data.accounts.find((a) => a.id === accountId);
  if (!acc) return;
  acc.currentBalance = addMoney(acc.currentBalance, delta, acc.currency);
}

function reverseTx(data: GuestData, tx: TransactionDTO) {
  if (tx.type === 'expense') {
    adjustBalance(data, tx.accountId, tx.accountAmount);
  } else if (tx.type === 'income') {
    adjustBalance(data, tx.accountId, negateMoney(tx.accountAmount, tx.accountCurrency));
  } else if (tx.type === 'transfer') {
    adjustBalance(data, tx.accountId, tx.accountAmount);
    if (tx.toAccountId && tx.toAccountAmount && tx.toAccountCurrency) {
      adjustBalance(data, tx.toAccountId, negateMoney(tx.toAccountAmount, tx.toAccountCurrency));
    }
  }
}

function applyTx(data: GuestData, tx: TransactionDTO) {
  if (tx.type === 'expense') {
    adjustBalance(data, tx.accountId, negateMoney(tx.accountAmount, tx.accountCurrency));
  } else if (tx.type === 'income') {
    adjustBalance(data, tx.accountId, tx.accountAmount);
  } else if (tx.type === 'transfer') {
    adjustBalance(data, tx.accountId, negateMoney(tx.accountAmount, tx.accountCurrency));
    if (tx.toAccountId && tx.toAccountAmount) {
      adjustBalance(data, tx.toAccountId, tx.toAccountAmount);
    }
  }
}

function computeBudgetDTOs(data: GuestData): BudgetDTO[] {
  const base = data.user.baseCurrency;
  const catMap = new Map(data.categories.map((c) => [c.id, c]));
  const now = new Date();
  return data.budgets
    .filter((b) => !b.isArchived)
    .map((b) => {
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

      let spent = '0.00';
      for (const tx of data.transactions) {
        if (tx.type !== 'expense') continue;
        const t = new Date(tx.date);
        if (t < start || t > end) continue;
        if (b.scope === 'category' && b.categoryId && tx.categoryId !== b.categoryId) continue;
        spent = addMoney(spent, tx.convertedAmount, base);
      }

      const limit = roundMoney(b.amount, base);
      const remaining = subMoney(limit, spent, base);
      const cat = b.categoryId ? catMap.get(b.categoryId) : undefined;
      return {
        id: b.id,
        name: b.name,
        scope: b.scope,
        categoryId: b.categoryId,
        categoryName: cat?.name || null,
        categoryColor: cat?.color || '#1D1D1F',
        period: b.period,
        currency: base,
        originalCurrency: b.currency,
        limit,
        spent,
        remaining,
        utilization: moneyPercentage(spent, limit),
        isOverBudget: toDecimal(spent).gt(toDecimal(limit)),
        startDate: start.toISOString(),
        endDate: end.toISOString(),
      };
    });
}

function resolveRange(preset: string | null) {
  const now = new Date();
  const sod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const eod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  switch (preset) {
    case 'today':
      return { start: sod(now), end: eod(now), preset: 'today' };
    case 'week': {
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1;
      const mon = new Date(now);
      mon.setDate(now.getDate() - diff);
      return { start: sod(mon), end: eod(now), preset: 'week' };
    }
    case '3months':
      return { start: new Date(now.getFullYear(), now.getMonth() - 2, 1), end: eod(now), preset: '3months' };
    case 'year':
      return { start: new Date(now.getFullYear(), 0, 1), end: eod(now), preset: 'year' };
    case 'month':
    default:
      return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: eod(now), preset: 'month' };
  }
}

export function handleGuestRequest<T>(path: string, options: RequestInit = {}): T | undefined {
  if (!isGuestMode()) return undefined;
  const method = (options.method || 'GET').toUpperCase();
  const [pathname, query = ''] = path.split('?');
  const sp = new URLSearchParams(query);
  const body = options.body ? JSON.parse(String(options.body)) : {};

  // Allow real auth endpoints to run so user can upgrade/sign in anytime
  if (
    pathname === '/api/auth/login' ||
    pathname === '/api/auth/register' ||
    pathname === '/api/auth/forgot-password' ||
    pathname === '/api/auth/reset-password' ||
    pathname === '/api/auth/verify-email'
  ) {
    return undefined;
  }

  const data = readData();

  if (pathname === '/api/auth/logout' && method === 'POST') {
    disableGuestMode();
    return { success: true } as T;
  }

  if (pathname === '/api/auth/me') {
    if (method === 'GET') {
      return { success: true, user: data.user } as T;
    }
    if (method === 'PATCH') {
      data.user = {
        ...data.user,
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.baseCurrency !== undefined ? { baseCurrency: body.baseCurrency } : {}),
        ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
        ...(body.dateFormat !== undefined ? { dateFormat: body.dateFormat } : {}),
      };
      writeData(data);
      return { success: true, user: data.user } as T;
    }
    if (method === 'DELETE') {
      clearGuestData();
      return { success: true } as T;
    }
  }

  if (pathname === '/api/auth/sessions') {
    return {
      success: true,
      sessions: [
        {
          id: 'local',
          deviceName: 'This Browser (Local Storage)',
          ipAddress: 'local',
          lastUsedAt: new Date().toISOString(),
          isCurrent: true,
        },
      ],
    } as T;
  }

  // Accounts
  if (pathname === '/api/accounts') {
    if (method === 'GET') {
      const includeArchived = sp.get('includeArchived') === 'true';
      const accounts = includeArchived ? data.accounts : data.accounts.filter((a) => !a.isArchived);
      return { success: true, accounts } as T;
    }
    if (method === 'POST') {
      const cur = (body.currency || data.user.baseCurrency).toUpperCase();
      const opening = roundMoney(body.openingBalance || '0', cur);
      const acc: AccountDTO = {
        id: genId(),
        name: body.name,
        type: body.type || 'bank',
        currency: cur,
        openingBalance: opening,
        currentBalance: opening,
        icon: body.icon || 'wallet',
        color: body.color || '#1D1D1F',
        isArchived: false,
        createdAt: new Date().toISOString(),
      };
      data.accounts.push(acc);
      if (!data.user.lastAccountId) data.user.lastAccountId = acc.id;
      writeData(data);
      return { success: true, account: acc } as T;
    }
  }

  if (pathname.startsWith('/api/accounts/')) {
    const id = pathname.split('/')[3];
    const idx = data.accounts.findIndex((a) => a.id === id);
    if (method === 'PATCH' && idx >= 0) {
      data.accounts[idx] = {
        ...data.accounts[idx],
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.isArchived !== undefined ? { isArchived: body.isArchived } : {}),
      };
      writeData(data);
      return { success: true, account: data.accounts[idx] } as T;
    }
    if (method === 'DELETE' && idx >= 0) {
      const hasTx = data.transactions.some((t) => t.accountId === id || t.toAccountId === id);
      if (hasTx) {
        throw new Error('This account has transactions. Archive it instead.');
      }
      data.accounts.splice(idx, 1);
      writeData(data);
      return { success: true } as T;
    }
  }

  // Categories
  if (pathname === '/api/categories') {
    if (method === 'GET') {
      const includeArchived = sp.get('includeArchived') === 'true';
      const typeFilter = sp.get('type');
      const categories = data.categories.filter(
        (c) => (includeArchived || !c.isArchived) && (!typeFilter || c.type === typeFilter)
      );
      return { success: true, categories } as T;
    }
    if (method === 'POST') {
      const cat: CategoryDTO = {
        id: genId(),
        name: body.name,
        type: body.type || 'expense',
        icon: body.icon || 'tag',
        color: body.color || '#1D1D1F',
        sortOrder: data.categories.length + 1,
        isDefault: false,
        isArchived: false,
      };
      data.categories.push(cat);
      writeData(data);
      return { success: true, category: cat } as T;
    }
  }

  if (pathname.startsWith('/api/categories/')) {
    const id = pathname.split('/')[3];
    const cat = data.categories.find((c) => c.id === id);
    if (method === 'PATCH' && cat) {
      if (body.isArchived !== undefined) cat.isArchived = body.isArchived;
      if (body.name !== undefined) cat.name = body.name;
      if (body.color !== undefined) cat.color = body.color;
      writeData(data);
      return { success: true, category: cat } as T;
    }
  }

  // Transactions
  if (pathname === '/api/transactions') {
    const accMap = new Map(data.accounts.map((a) => [a.id, a]));
    const catMap = new Map(data.categories.map((c) => [c.id, c]));

    if (method === 'GET') {
      const search = (sp.get('search') || '').trim().toLowerCase();
      const typeFilter = sp.get('type');
      const accountId = sp.get('accountId');
      const page = Math.max(1, Number(sp.get('page') || '1'));
      const limit = Math.min(100, Number(sp.get('limit') || '30'));

      let items = [...data.transactions];
      if (typeFilter) items = items.filter((t) => t.type === typeFilter);
      if (accountId) items = items.filter((t) => t.accountId === accountId || t.toAccountId === accountId);
      if (search) {
        items = items.filter(
          (t) =>
            (t.description || '').toLowerCase().includes(search) ||
            (t.notes || '').toLowerCase().includes(search) ||
            (t.tags || []).some((tg) => tg.toLowerCase().includes(search))
        );
      }
      items.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

      const total = items.length;
      const sliced = items.slice((page - 1) * limit, page * limit).map((tx) => ({
        ...tx,
        accountName: accMap.get(tx.accountId)?.name || 'Account',
        toAccountName: tx.toAccountId ? accMap.get(tx.toAccountId)?.name || 'Account' : null,
        categoryName: tx.categoryId
          ? catMap.get(tx.categoryId)?.name || 'Other'
          : tx.type === 'transfer'
          ? 'Transfer'
          : 'Uncategorized',
        categoryColor: tx.categoryId ? catMap.get(tx.categoryId)?.color || '#6E6E73' : '#6E6E73',
      }));

      return {
        success: true,
        transactions: sliced,
        pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
      } as T;
    }

    if (method === 'POST') {
      const fromAcc = accMap.get(body.accountId);
      if (!fromAcc) throw new Error('Account not found');
      const toAcc = body.toAccountId ? accMap.get(body.toAccountId) : undefined;
      const cur = (body.currency || fromAcc.currency).toUpperCase();
      const amt = roundMoney(body.amount, cur);
      const rate = body.manualExchangeRate ? String(body.manualExchangeRate) : '1';
      const converted =
        cur === data.user.baseCurrency
          ? amt
          : roundMoney(toDecimal(amt).times(toDecimal(rate)), data.user.baseCurrency);

      const tx: TransactionDTO = {
        id: genId(),
        type: body.type,
        accountId: body.accountId,
        toAccountId: body.type === 'transfer' ? body.toAccountId || null : null,
        categoryId: body.type === 'transfer' ? null : body.categoryId || null,
        originalAmount: amt,
        originalCurrency: cur,
        accountAmount: amt,
        accountCurrency: fromAcc.currency,
        toAccountAmount: body.type === 'transfer' && toAcc ? amt : null,
        toAccountCurrency: body.type === 'transfer' && toAcc ? toAcc.currency : null,
        baseCurrency: data.user.baseCurrency,
        exchangeRate: rate,
        convertedAmount: converted,
        exchangeRateProvider: body.manualExchangeRate ? 'manual' : 'local',
        exchangeRateTimestamp: new Date().toISOString(),
        isManualRate: Boolean(body.manualExchangeRate),
        date: body.date || new Date().toISOString(),
        description: body.description || '',
        notes: body.notes || '',
        tags: body.tags || [],
        source: body.source || 'web',
        idempotencyKey: body.idempotencyKey,
        createdAt: new Date().toISOString(),
      };

      data.transactions.unshift(tx);
      applyTx(data, tx);
      data.user.lastAccountId = tx.accountId;
      if (tx.type === 'expense' && tx.categoryId) data.user.lastExpenseCategoryId = tx.categoryId;
      if (tx.type === 'income' && tx.categoryId) data.user.lastIncomeCategoryId = tx.categoryId;
      writeData(data);
      return { success: true, transaction: tx } as T;
    }
  }

  if (pathname.startsWith('/api/transactions/')) {
    const id = pathname.split('/')[3];
    const idx = data.transactions.findIndex((t) => t.id === id);
    if (idx < 0) throw new Error('Transaction not found');
    const existing = data.transactions[idx];

    if (method === 'PATCH') {
      reverseTx(data, existing);
      const nextType = body.type || existing.type;
      const nextCur = (body.currency || existing.originalCurrency).toUpperCase();
      const nextAmt = roundMoney(body.amount || existing.originalAmount, nextCur);
      const updated: TransactionDTO = {
        ...existing,
        type: nextType,
        accountId: body.accountId || existing.accountId,
        toAccountId: nextType === 'transfer' ? body.toAccountId ?? existing.toAccountId : null,
        categoryId: nextType === 'transfer' ? null : body.categoryId ?? existing.categoryId,
        originalAmount: nextAmt,
        originalCurrency: nextCur,
        accountAmount: nextAmt,
        toAccountAmount: nextType === 'transfer' ? nextAmt : null,
        convertedAmount: nextAmt,
        date: body.date || existing.date,
        description: body.description !== undefined ? body.description : existing.description,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        tags: body.tags !== undefined ? body.tags : existing.tags,
      };
      data.transactions[idx] = updated;
      applyTx(data, updated);
      writeData(data);
      return { success: true, transaction: updated } as T;
    }

    if (method === 'DELETE') {
      reverseTx(data, existing);
      data.transactions.splice(idx, 1);
      writeData(data);
      return { success: true } as T;
    }
  }

  // Budgets
  if (pathname === '/api/budgets') {
    if (method === 'GET') {
      return { success: true, budgets: computeBudgetDTOs(data) } as T;
    }
    if (method === 'POST') {
      data.budgets.push({
        id: genId(),
        name: body.name,
        scope: body.scope,
        categoryId: body.scope === 'category' ? body.categoryId || null : null,
        period: body.period,
        amount: roundMoney(body.amount, data.user.baseCurrency),
        currency: body.currency || data.user.baseCurrency,
        startDate: body.startDate || null,
        endDate: body.endDate || null,
        isArchived: false,
      });
      writeData(data);
      return { success: true } as T;
    }
  }

  if (pathname.startsWith('/api/budgets/') && method === 'DELETE') {
    const id = pathname.split('/')[3];
    data.budgets = data.budgets.filter((b) => b.id !== id);
    writeData(data);
    return { success: true } as T;
  }

  // Analytics
  if (pathname === '/api/analytics') {
    const base = data.user.baseCurrency;
    const { start, end, preset } = resolveRange(sp.get('preset'));
    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    const accMap = new Map(data.accounts.map((a) => [a.id, a]));

    let totalBalance = '0.00';
    for (const a of data.accounts.filter((x) => !x.isArchived)) {
      totalBalance = addMoney(totalBalance, a.currentBalance, base);
    }

    let totalIncome = '0.00';
    let totalExpenses = '0.00';
    const catTotals = new Map<string, string>();
    const dailyMap = new Map<string, { date: string; income: string; expense: string }>();

    for (const tx of data.transactions) {
      if (tx.type === 'transfer') continue;
      const d = new Date(tx.date);
      if (d < start || d > end) continue;
      const dk = tx.date.slice(0, 10);
      const entry = dailyMap.get(dk) || { date: dk, income: '0.00', expense: '0.00' };
      if (tx.type === 'income') {
        totalIncome = addMoney(totalIncome, tx.convertedAmount, base);
        entry.income = addMoney(entry.income, tx.convertedAmount, base);
      } else {
        totalExpenses = addMoney(totalExpenses, tx.convertedAmount, base);
        entry.expense = addMoney(entry.expense, tx.convertedAmount, base);
        const cid = tx.categoryId || 'uncategorized';
        catTotals.set(cid, addMoney(catTotals.get(cid) || '0.00', tx.convertedAmount, base));
      }
      dailyMap.set(dk, entry);
    }

    const netSavings = subMoney(totalIncome, totalExpenses, base);
    const budgets = computeBudgetDTOs(data);
    const res: DashboardAnalyticsDTO = {
      baseCurrency: base,
      range: { preset, start: start.toISOString(), end: end.toISOString() },
      summary: {
        totalBalance,
        totalIncome,
        totalExpenses,
        netSavings,
        savingsRate: moneyPercentage(toDecimal(netSavings).gt(0) ? netSavings : '0', totalIncome),
        overallBudget: budgets.find((b) => b.scope === 'overall') || null,
      },
      charts: {
        monthlyHistory: Array.from({ length: 6 }, (_, i) => {
          const d = new Date(new Date().getFullYear(), new Date().getMonth() - (5 - i), 1);
          const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          let inc = '0.00';
          let exp = '0.00';
          for (const tx of data.transactions) {
            if (tx.type === 'transfer' || !tx.date.startsWith(mk)) continue;
            if (tx.type === 'income') inc = addMoney(inc, tx.convertedAmount, base);
            else exp = addMoney(exp, tx.convertedAmount, base);
          }
          return {
            month: d.toLocaleString('en-US', { month: 'short' }),
            income: toNumber(inc),
            expense: toNumber(exp),
            savings: toNumber(subMoney(inc, exp, base)),
          };
        }),
        dailyTrends: Array.from(dailyMap.values())
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((d) => ({
            date: d.date.slice(5),
            income: toNumber(d.income),
            expense: toNumber(d.expense),
          })),
        categoryBreakdown: Array.from(catTotals.entries())
          .map(([cid, amount]) => ({
            categoryId: cid,
            name: catMap.get(cid)?.name || 'Uncategorized',
            color: catMap.get(cid)?.color || '#6E6E73',
            amount,
            value: toNumber(amount),
            percentage: moneyPercentage(amount, totalExpenses),
          }))
          .sort((a, b) => b.value - a.value),
        accountDistribution: data.accounts
          .filter((a) => !a.isArchived)
          .map((a) => ({
            id: a.id,
            name: a.name,
            type: a.type,
            currency: a.currency,
            balance: a.currentBalance,
            convertedBalance: a.currentBalance,
            value: Math.max(0, toNumber(a.currentBalance)),
            color: a.color,
          })),
      },
      budgets,
      recentTransactions: data.transactions.slice(0, 8).map((tx) => ({
        ...tx,
        accountName: accMap.get(tx.accountId)?.name || 'Account',
        toAccountName: tx.toAccountId ? accMap.get(tx.toAccountId)?.name || 'Account' : null,
        categoryName: tx.categoryId
          ? catMap.get(tx.categoryId)?.name || 'Other'
          : tx.type === 'transfer'
          ? 'Transfer'
          : 'Uncategorized',
      })),
    };
    return { success: true, ...res } as T;
  }

  return undefined;
}
