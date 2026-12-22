import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Debt } from '@/models/Debt';
import { Account } from '@/models/Account';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { addMoney, roundMoney } from '@/lib/money';

const createSchema = z.object({
  personName: z.string().trim().min(1).max(80),
  direction: z.enum(['lent', 'borrowed']),
  amount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  currency: z.string().trim().toUpperCase().optional(),
  accountId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional().nullable(),
  dueDate: z.string().optional().nullable(),
  notes: z.string().trim().max(300).default(''),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();
    const [items, accounts] = await Promise.all([
      Debt.find({ userId: user._id }).sort({ status: 1, dueDate: 1, createdAt: -1 }).lean(),
      Account.find({ userId: user._id }).select('name').lean(),
    ]);
    const accMap = new Map(accounts.map((a) => [a._id.toString(), a.name]));

    let totalLent = '0.00';
    let totalBorrowed = '0.00';
    const serialized = items.map((d) => {
      const amt = roundMoney(d.amount.toString(), d.currency);
      if (d.status === 'open') {
        if (d.direction === 'lent') totalLent = addMoney(totalLent, amt, user.baseCurrency);
        else totalBorrowed = addMoney(totalBorrowed, amt, user.baseCurrency);
      }
      return {
        id: d._id.toString(),
        personName: d.personName,
        direction: d.direction,
        amount: amt,
        currency: d.currency,
        accountId: d.accountId ? d.accountId.toString() : null,
        accountName: d.accountId ? accMap.get(d.accountId.toString()) || 'Account' : null,
        dueDate: d.dueDate ? new Date(d.dueDate).toISOString() : null,
        notes: d.notes || '',
        status: d.status,
        settledAt: d.settledAt ? new Date(d.settledAt).toISOString() : null,
      };
    });

    return NextResponse.json({
      success: true,
      debts: serialized,
      summary: { totalLent, totalBorrowed, currency: user.baseCurrency },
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
    const cur = (input.currency || user.baseCurrency).toUpperCase();
    const doc = await Debt.create({
      userId: user._id,
      personName: input.personName,
      direction: input.direction,
      amount: mongoose.Types.Decimal128.fromString(roundMoney(input.amount, cur)),
      currency: cur,
      accountId: input.accountId || null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      notes: input.notes,
      status: 'open',
    });
    return NextResponse.json({ success: true, id: doc._id.toString() }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
