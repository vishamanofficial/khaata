import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Debt } from '@/models/Debt';
import { requireUser } from '@/lib/auth';
import { handleApiError, NotFoundError } from '@/lib/errors';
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

    const accountId = body?.accountId || debt.accountId?.toString();
    if (accountId) {
      await createLedgerTransaction(user, {
        type: debt.direction === 'lent' ? 'income' : 'expense',
        accountId,
        amount: debt.amount.toString(),
        currency: debt.currency,
        date: new Date().toISOString(),
        description:
          debt.direction === 'lent'
            ? `Settled by ${debt.personName}`
            : `Repaid to ${debt.personName}`,
        notes: debt.notes || 'Split / Debt settlement',
        source: 'api',
      });
    }

    debt.status = 'settled';
    debt.settledAt = new Date();
    await debt.save();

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
    const res = await Debt.deleteOne({ _id: id, userId: user._id });
    if (res.deletedCount === 0) throw new NotFoundError('Entry not found');
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
