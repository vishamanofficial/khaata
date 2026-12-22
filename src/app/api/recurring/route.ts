import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Recurring } from '@/models/Recurring';
import { Account } from '@/models/Account';
import { Category } from '@/models/Category';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { addMoney, roundMoney, toDecimal } from '@/lib/money';
import { createLedgerTransaction } from '@/services/ledger';

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(['expense', 'income']).default('expense'),
  amount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  currency: z.string().trim().toUpperCase().optional(),
  accountId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional().nullable(),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']).default('monthly'),
  nextDueDate: z.string(),
  isSubscription: z.boolean().default(false),
  autoPost: z.boolean().default(false),
});

function advanceDueDate(date: Date, frequency: 'daily' | 'weekly' | 'monthly' | 'yearly'): Date {
  const next = new Date(date);
  if (frequency === 'daily') next.setDate(next.getDate() + 1);
  else if (frequency === 'weekly') next.setDate(next.getDate() + 7);
  else if (frequency === 'yearly') next.setFullYear(next.getFullYear() + 1);
  else next.setMonth(next.getMonth() + 1);
  return next;
}

function serialize(r: any, accMap: Map<string, string>, catMap: Map<string, string>) {
  return {
    id: r._id.toString(),
    name: r.name,
    type: r.type,
    amount: roundMoney(r.amount.toString(), r.currency),
    currency: r.currency,
    accountId: r.accountId.toString(),
    accountName: accMap.get(r.accountId.toString()) || 'Account',
    categoryId: r.categoryId ? r.categoryId.toString() : null,
    categoryName: r.categoryId ? catMap.get(r.categoryId.toString()) || 'Other' : 'Uncategorized',
    frequency: r.frequency,
    nextDueDate: new Date(r.nextDueDate).toISOString(),
    isSubscription: Boolean(r.isSubscription),
    isActive: Boolean(r.isActive),
    autoPost: Boolean(r.autoPost),
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();

    // Auto-post due recurring items with autoPost enabled (capped per item to avoid runaway loops)
    const nowEnd = new Date();
    nowEnd.setHours(23, 59, 59, 999);
    const autoDue = await Recurring.find({
      userId: user._id,
      isActive: true,
      autoPost: true,
      nextDueDate: { $lte: nowEnd },
    });
    for (const rec of autoDue) {
      let guard = 0;
      while (new Date(rec.nextDueDate) <= nowEnd && guard < 12) {
        await createLedgerTransaction(user, {
          type: rec.type,
          accountId: rec.accountId.toString(),
          categoryId: rec.categoryId?.toString() || null,
          amount: rec.amount.toString(),
          currency: rec.currency,
          date: new Date(rec.nextDueDate).toISOString(),
          description: rec.name,
          notes: rec.isSubscription ? 'Auto-posted subscription' : 'Auto-posted recurring entry',
          idempotencyKey: `autopost-${rec._id.toString()}-${new Date(rec.nextDueDate).toISOString().slice(0, 10)}`,
          source: 'api',
        });
        rec.nextDueDate = advanceDueDate(rec.nextDueDate, rec.frequency);
        guard += 1;
      }
      await rec.save();
    }
    const [items, accounts, categories] = await Promise.all([
      Recurring.find({ userId: user._id, isActive: true }).sort({ nextDueDate: 1 }).lean(),
      Account.find({ userId: user._id }).select('name').lean(),
      Category.find({ userId: user._id }).select('name').lean(),
    ]);
    const accMap = new Map(accounts.map((a) => [a._id.toString(), a.name]));
    const catMap = new Map(categories.map((c) => [c._id.toString(), c.name]));

    let monthlySubscriptions = '0.00';
    const next7End = new Date();
    next7End.setDate(next7End.getDate() + 7);
    const dueSoon: ReturnType<typeof serialize>[] = [];

    const serialized = items.map((r) => {
      const s = serialize(r, accMap, catMap);
      if (s.type === 'expense' && s.isSubscription) {
        const mult =
          s.frequency === 'yearly'
            ? toDecimal(1).div(12)
            : s.frequency === 'weekly'
            ? toDecimal(4.33)
            : s.frequency === 'daily'
            ? toDecimal(30)
            : toDecimal(1);
        monthlySubscriptions = addMoney(
          monthlySubscriptions,
          toDecimal(s.amount).times(mult).toString(),
          user.baseCurrency
        );
      }
      if (new Date(s.nextDueDate) <= next7End) dueSoon.push(s);
      return s;
    });

    return NextResponse.json({
      success: true,
      items: serialized,
      dueSoon,
      monthlySubscriptions,
      baseCurrency: user.baseCurrency,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const input = createSchema.parse(await req.json());
    await connectDB();

    const currency = (input.currency || user.baseCurrency).toUpperCase();
    const doc = await Recurring.create({
      userId: user._id,
      name: input.name,
      type: input.type,
      amount: mongoose.Types.Decimal128.fromString(roundMoney(input.amount, currency)),
      currency,
      accountId: input.accountId,
      categoryId: input.categoryId || null,
      frequency: input.frequency,
      nextDueDate: new Date(input.nextDueDate),
      isSubscription: input.isSubscription,
      isActive: true,
      autoPost: input.autoPost,
    });

    return NextResponse.json({ success: true, id: doc._id.toString() }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
