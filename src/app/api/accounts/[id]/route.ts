import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Account } from '@/models/Account';
import { Transaction } from '@/models/Transaction';
import { requireUser } from '@/lib/auth';
import { updateAccountSchema } from '@/lib/validators';
import { ConflictError, handleApiError, NotFoundError } from '@/lib/errors';
import { serializeAccount, serializeTransaction } from '@/services/ledger';

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await connectDB();

    const acc = await Account.findOne({ _id: id, userId: user._id }).lean();
    if (!acc) throw new NotFoundError('Account not found');

    const transactions = await Transaction.find({
      userId: user._id,
      $or: [{ accountId: acc._id }, { toAccountId: acc._id }],
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json({
      success: true,
      account: serializeAccount(acc),
      transactions: transactions.map((t) => serializeTransaction(t)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json();
    const input = updateAccountSchema.parse(body);

    await connectDB();
    const acc = await Account.findOne({ _id: id, userId: user._id });
    if (!acc) throw new NotFoundError('Account not found');

    if (input.name !== undefined) acc.name = input.name;
    if (input.type !== undefined) acc.type = input.type;
    if (input.icon !== undefined) acc.icon = input.icon;
    if (input.color !== undefined) acc.color = input.color;
    if (input.statementDay !== undefined) acc.statementDay = input.statementDay;
    if (input.dueDay !== undefined) acc.dueDay = input.dueDay;
    if (input.isArchived !== undefined) acc.isArchived = input.isArchived;

    await acc.save();
    return NextResponse.json({ success: true, account: serializeAccount(acc) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await connectDB();

    const acc = await Account.findOne({ _id: id, userId: user._id });
    if (!acc) throw new NotFoundError('Account not found');

    const txCount = await Transaction.countDocuments({
      userId: user._id,
      $or: [{ accountId: acc._id }, { toAccountId: acc._id }],
    });
    if (txCount > 0) {
      throw new ConflictError(
        'This account has historical transactions. Archive it instead to preserve your financial records.'
      );
    }

    await Account.deleteOne({ _id: acc._id, userId: user._id });
    return NextResponse.json({ success: true, message: 'Account deleted.' });
  } catch (err) {
    return handleApiError(err);
  }
}
