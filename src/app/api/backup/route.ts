import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Account } from '@/models/Account';
import { Category } from '@/models/Category';
import { Transaction } from '@/models/Transaction';
import { Budget } from '@/models/Budget';
import { Recurring } from '@/models/Recurring';
import { Template } from '@/models/Template';
import { Debt } from '@/models/Debt';
import { Goal } from '@/models/Goal';
import { requireUser, serializeUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { roundMoney } from '@/lib/money';
import {
  createLedgerTransaction,
  serializeAccount,
  serializeBudget,
  serializeCategory,
  serializeTransaction,
} from '@/services/ledger';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();
    const [accounts, categories, transactions, budgets, recurring, templates, debts, goals] =
      await Promise.all([
        Account.find({ userId: user._id }).lean(),
        Category.find({ userId: user._id }).lean(),
        Transaction.find({ userId: user._id }).sort({ date: -1 }).lean(),
        Budget.find({ userId: user._id }).lean(),
        Recurring.find({ userId: user._id }).lean(),
        Template.find({ userId: user._id }).lean(),
        Debt.find({ userId: user._id }).lean(),
        Goal.find({ userId: user._id }).lean(),
      ]);

    const payload = {
      app: 'Khaata',
      version: 1,
      exportedAt: new Date().toISOString(),
      user: serializeUser(user),
      accounts: accounts.map((a) => serializeAccount(a)),
      categories: categories.map((c) => serializeCategory(c)),
      transactions: transactions.map((t) => serializeTransaction(t)),
      budgets: budgets.map((b) => serializeBudget(b)),
      recurring: recurring.map((r) => ({
        name: r.name,
        type: r.type,
        amount: roundMoney(r.amount.toString(), r.currency),
        currency: r.currency,
        frequency: r.frequency,
        nextDueDate: new Date(r.nextDueDate).toISOString(),
        isSubscription: r.isSubscription,
      })),
      templates: templates.map((t) => ({
        name: t.name,
        type: t.type,
        amount: roundMoney(t.amount.toString(), t.currency),
        currency: t.currency,
        description: t.description,
      })),
      debts: debts.map((d) => ({
        personName: d.personName,
        direction: d.direction,
        amount: roundMoney(d.amount.toString(), d.currency),
        currency: d.currency,
        dueDate: d.dueDate ? new Date(d.dueDate).toISOString() : null,
        notes: d.notes,
        status: d.status,
      })),
      goals: goals.map((g) => ({
        name: g.name,
        targetAmount: roundMoney(g.targetAmount.toString(), g.currency),
        currentAmount: roundMoney(g.currentAmount.toString(), g.currency),
        currency: g.currency,
        targetDate: g.targetDate ? new Date(g.targetDate).toISOString() : null,
        color: g.color,
      })),
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="khaata-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// Restores JSON backup OR migrates Local Guest Storage into Cloud Account
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const data = await req.json();
    await connectDB();

    const accountMap = new Map<string, string>();
    const categoryMap = new Map<string, string>();

    const existingCats = await Category.find({ userId: user._id }).lean();
    for (const c of existingCats) {
      categoryMap.set(`${c.type}:${c.name.toLowerCase()}`, c._id.toString());
    }

    let importedAccounts = 0;
    let importedCategories = 0;
    let importedTransactions = 0;

    for (const c of Array.isArray(data?.categories) ? data.categories : []) {
      const key = `${c.type || 'expense'}:${String(c.name || '').toLowerCase()}`;
      if (categoryMap.has(key)) {
        if (c.id) categoryMap.set(c.id, categoryMap.get(key)!);
        continue;
      }
      if (!c.name) continue;
      const created = await Category.create({
        userId: user._id,
        name: c.name,
        type: c.type === 'income' ? 'income' : 'expense',
        icon: c.icon || 'tag',
        color: c.color || '#1D1D1F',
        sortOrder: Number(c.sortOrder || 50),
        isDefault: Boolean(c.isDefault),
        isArchived: Boolean(c.isArchived),
      });
      categoryMap.set(key, created._id.toString());
      if (c.id) categoryMap.set(c.id, created._id.toString());
      importedCategories += 1;
    }

    for (const a of Array.isArray(data?.accounts) ? data.accounts : []) {
      if (!a.name) continue;
      const existing = await Account.findOne({ userId: user._id, name: a.name }).lean();
      if (existing) {
        if (a.id) accountMap.set(a.id, existing._id.toString());
        continue;
      }
      const cur = String(a.currency || user.baseCurrency).toUpperCase();
      const opening = roundMoney(a.openingBalance || '0', cur);
      const created = await Account.create({
        userId: user._id,
        name: a.name,
        type: a.type || 'bank',
        currency: cur,
        openingBalance: mongoose.Types.Decimal128.fromString(opening),
        currentBalance: mongoose.Types.Decimal128.fromString(opening),
        icon: a.icon || 'wallet',
        color: a.color || '#1D1D1F',
        isArchived: Boolean(a.isArchived),
      });
      if (a.id) accountMap.set(a.id, created._id.toString());
      importedAccounts += 1;
    }

    for (const tx of Array.isArray(data?.transactions) ? data.transactions : []) {
      const mappedAcc = accountMap.get(tx.accountId);
      if (!mappedAcc) continue;
      const mappedTo = tx.toAccountId ? accountMap.get(tx.toAccountId) || null : null;
      const mappedCat = tx.categoryId ? categoryMap.get(tx.categoryId) || null : null;
      const idemKey = tx.idempotencyKey || (tx.id ? `import-${tx.id}` : undefined);

      try {
        await createLedgerTransaction(user, {
          type: tx.type === 'income' ? 'income' : tx.type === 'transfer' ? 'transfer' : 'expense',
          accountId: mappedAcc,
          toAccountId: tx.type === 'transfer' ? mappedTo : null,
          categoryId: tx.type === 'transfer' ? null : mappedCat,
          amount: String(tx.originalAmount || tx.amount || '0'),
          currency: tx.originalCurrency || tx.currency || user.baseCurrency,
          date: tx.date || new Date().toISOString(),
          description: tx.description || '',
          notes: tx.notes || '',
          tags: Array.isArray(tx.tags) ? tx.tags : [],
          idempotencyKey: idemKey,
          source: 'api',
        });
        importedTransactions += 1;
      } catch {
        // skip duplicates/invalid rows safely
      }
    }

    return NextResponse.json({
      success: true,
      imported: {
        accounts: importedAccounts,
        categories: importedCategories,
        transactions: importedTransactions,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
