import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Debt } from '@/models/Debt';
import { Account } from '@/models/Account';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { addMoney, roundMoney, subMoney, toDecimal } from '@/lib/money';
import { createLedgerTransaction } from '@/services/ledger';

const createSchema = z.object({
  personName: z.string().trim().min(1).max(80),
  direction: z.enum(['lent', 'borrowed']),
  amount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  currency: z.string().trim().toUpperCase().optional(),
  accountId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional().nullable(),
  dueDate: z.string().optional().nullable(),
  notes: z.string().trim().max(300).default(''),
});

const splitBillSchema = z.object({
  mode: z.literal('split_bill'),
  totalAmount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  friends: z.array(z.string().trim().min(1).max(80)).min(1).max(20),
  accountId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional().nullable(),
  description: z.string().trim().min(1).max(160),
  currency: z.string().trim().toUpperCase().optional(),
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
    const personNetMap = new Map<string, string>();
    const serialized = items.map((d) => {
      const amt = roundMoney(d.amount.toString(), d.currency);
      const settledAmt = roundMoney(d.settledAmount?.toString() || '0.00', d.currency);
      const rawRem = subMoney(amt, settledAmt, d.currency);
      const remaining = toDecimal(rawRem).gt(0) ? rawRem : '0.00';
      if (d.status === 'open') {
        if (d.direction === 'lent') {
          totalLent = addMoney(totalLent, remaining, user.baseCurrency);
          personNetMap.set(
            d.personName,
            addMoney(personNetMap.get(d.personName) || '0.00', remaining, user.baseCurrency)
          );
        } else {
          totalBorrowed = addMoney(totalBorrowed, remaining, user.baseCurrency);
          personNetMap.set(
            d.personName,
            subMoney(personNetMap.get(d.personName) || '0.00', remaining, user.baseCurrency)
          );
        }
      }
      return {
        id: d._id.toString(),
        personName: d.personName,
        direction: d.direction,
        amount: amt,
        settledAmount: settledAmt,
        remainingAmount: d.status === 'settled' ? '0.00' : remaining,
        currency: d.currency,
        accountId: d.accountId ? d.accountId.toString() : null,
        accountName: d.accountId ? accMap.get(d.accountId.toString()) || 'Account' : null,
        dueDate: d.dueDate ? new Date(d.dueDate).toISOString() : null,
        notes: d.notes || '',
        splitGroupId: d.splitGroupId || null,
        status: d.status,
        settledAt: d.settledAt ? new Date(d.settledAt).toISOString() : null,
      };
    });

    const netByPerson = Array.from(personNetMap.entries())
      .map(([personName, net]) => ({ personName, net }))
      .filter((p) => !toDecimal(p.net).isZero())
      .sort((a, b) => Math.abs(Number(b.net)) - Math.abs(Number(a.net)));

    return NextResponse.json({
      success: true,
      debts: serialized,
      netByPerson,
      summary: { totalLent, totalBorrowed, currency: user.baseCurrency },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    await connectDB();

    if (body?.mode === 'split_bill') {
      const split = splitBillSchema.parse(body);
      const cur = (split.currency || user.baseCurrency).toUpperCase();
      const totalPeople = split.friends.length + 1;
      const perPerson = roundMoney(toDecimal(split.totalAmount).div(totalPeople).toString(), cur);
      const splitGroupId = `split-${Date.now()}`;

      // Record ONLY the user's share as personal expense so analytics aren't inflated
      await createLedgerTransaction(user, {
        type: 'expense',
        accountId: split.accountId,
        categoryId: split.categoryId || null,
        amount: perPerson,
        currency: cur,
        date: new Date().toISOString(),
        description: `${split.description} (your share)`,
        notes: `Split ${totalPeople} ways of ${cur} ${roundMoney(split.totalAmount, cur)}`,
        source: 'api',
      });

      for (const friend of split.friends) {
        await Debt.create({
          userId: user._id,
          personName: friend,
          direction: 'lent',
          amount: mongoose.Types.Decimal128.fromString(perPerson),
          settledAmount: mongoose.Types.Decimal128.fromString('0.00'),
          currency: cur,
          accountId: split.accountId,
          notes: split.description,
          splitGroupId,
          status: 'open',
        });
      }

      return NextResponse.json(
        { success: true, splitGroupId, perPerson, friendsCount: split.friends.length },
        { status: 201 }
      );
    }

    const input = createSchema.parse(body);
    const cur = (input.currency || user.baseCurrency).toUpperCase();
    const doc = await Debt.create({
      userId: user._id,
      personName: input.personName,
      direction: input.direction,
      amount: mongoose.Types.Decimal128.fromString(roundMoney(input.amount, cur)),
      settledAmount: mongoose.Types.Decimal128.fromString('0.00'),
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
