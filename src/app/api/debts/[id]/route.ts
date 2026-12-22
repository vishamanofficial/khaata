import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Debt } from '@/models/Debt';
import { requireUser } from '@/lib/auth';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { addMoney, roundMoney, subMoney, toDecimal } from '@/lib/money';
import { createLedgerTransaction } from '@/services/ledger';

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    await connectDB();

    const debt = await Debt.findOne({ _id: id, userId: user._id });
    if (!debt) throw new NotFoundError('Entry not found');

    if (debt.status === 'settled') {
      return NextResponse.json({ success: true, alreadySettled: true });
    }

    const totalAmt = roundMoney(debt.amount.toString(), debt.currency);
    const alreadySettled = roundMoney(debt.settledAmount?.toString() || '0.00', debt.currency);
    const remaining = subMoney(totalAmt, alreadySettled, debt.currency);

    const reqSettle = body?.settleAmount ? roundMoney(String(body.settleAmount), debt.currency) : remaining;
    const payAmt = toDecimal(reqSettle).gt(toDecimal(remaining)) ? remaining : reqSettle;

    if (toDecimal(payAmt).lte(0)) {
      return NextResponse.json({ success: true });
    }

    const newSettled = addMoney(alreadySettled, payAmt, debt.currency);
    const isFullySettled = toDecimal(newSettled).gte(toDecimal(totalAmt));

    const accountId = body?.accountId || debt.accountId?.toString();
    if (accountId) {
      await createLedgerTransaction(user, {
        type: debt.direction === 'lent' ? 'income' : 'expense',
        accountId,
        amount: payAmt,
        currency: debt.currency,
        date: new Date().toISOString(),
        description:
          debt.direction === 'lent'
            ? `${isFullySettled ? 'Settled' : 'Partial payment'} by ${debt.personName}`
            : `${isFullySettled ? 'Repaid' : 'Partial repayment'} to ${debt.personName}`,
        notes: debt.notes || 'Split / Debt settlement',
        source: 'api',
      });
    }

    debt.settledAmount = mongoose.Types.Decimal128.fromString(isFullySettled ? totalAmt : newSettled);
    if (isFullySettled) {
      debt.status = 'settled';
      debt.settledAt = new Date();
    }
    await debt.save();

    return NextResponse.json({
      success: true,
      settled: isFullySettled,
      settledAmount: isFullySettled ? totalAmt : newSettled,
      remainingAmount: isFullySettled ? '0.00' : subMoney(totalAmt, newSettled, debt.currency),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await connectDB();
    const res = await Debt.deleteOne({ _id: id, userId: user._id });
    if (res.deletedCount === 0) throw new NotFoundError('Entry not found');
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
