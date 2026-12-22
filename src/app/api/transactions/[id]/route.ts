import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Transaction } from '@/models/Transaction';
import { requireUser } from '@/lib/auth';
import { updateTransactionSchema } from '@/lib/validators';
import { handleApiError, NotFoundError } from '@/lib/errors';
import {
  deleteLedgerTransaction,
  serializeTransaction,
  updateLedgerTransaction,
} from '@/services/ledger';

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await connectDB();

    const tx = await Transaction.findOne({ _id: id, userId: user._id }).lean();
    if (!tx) throw new NotFoundError('Transaction not found');

    return NextResponse.json({ success: true, transaction: serializeTransaction(tx) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json();
    const input = updateTransactionSchema.parse(body);

    const updated = await updateLedgerTransaction(user, id, input);
    return NextResponse.json({ success: true, transaction: serializeTransaction(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await deleteLedgerTransaction(user, id);
    return NextResponse.json({ success: true, message: 'Transaction deleted.' });
  } catch (err) {
    return handleApiError(err);
  }
}
