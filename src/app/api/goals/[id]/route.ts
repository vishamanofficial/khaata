import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Goal } from '@/models/Goal';
import { requireUser } from '@/lib/auth';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { addMoney, roundMoney } from '@/lib/money';
import { createLedgerTransaction } from '@/services/ledger';

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json();
    await connectDB();

    const goal = await Goal.findOne({ _id: id, userId: user._id });
    if (!goal) throw new NotFoundError('Goal not found');

    if (body.addAmount !== undefined) {
      const addStr = roundMoney(String(body.addAmount), goal.currency);
      const next = addMoney(goal.currentAmount.toString(), addStr, goal.currency);
      goal.currentAmount = mongoose.Types.Decimal128.fromString(next);
      if (body.accountId && /^[0-9a-fA-F]{24}$/.test(String(body.accountId))) {
        await createLedgerTransaction(user, {
          type: 'expense',
          accountId: String(body.accountId),
          amount: addStr,
          currency: goal.currency,
          date: new Date().toISOString(),
          description: `Saved to goal: ${goal.name}`,
          notes: 'Goal contribution',
          source: 'api',
        });
      }
    } else if (body.currentAmount !== undefined) {
      goal.currentAmount = mongoose.Types.Decimal128.fromString(
        roundMoney(String(body.currentAmount), goal.currency)
      );
    }
    if (body.name !== undefined) goal.name = String(body.name).trim();
    if (body.targetAmount !== undefined) {
      goal.targetAmount = mongoose.Types.Decimal128.fromString(
        roundMoney(String(body.targetAmount), goal.currency)
      );
    }
    await goal.save();
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await connectDB();
    const res = await Goal.deleteOne({ _id: id, userId: user._id });
    if (res.deletedCount === 0) throw new NotFoundError('Goal not found');
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
