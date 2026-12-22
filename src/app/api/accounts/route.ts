import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Account } from '@/models/Account';
import { User } from '@/models/User';
import { requireUser } from '@/lib/auth';
import { createAccountSchema } from '@/lib/validators';
import { handleApiError } from '@/lib/errors';
import { roundMoney } from '@/lib/money';
import { serializeAccount } from '@/services/ledger';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();
    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';
    const filter: Record<string, unknown> = { userId: user._id };
    if (!includeArchived) filter.isArchived = false;

    const accounts = await Account.find(filter).sort({ isArchived: 1, createdAt: 1 }).lean();
    return NextResponse.json({
      success: true,
      accounts: accounts.map((a) => serializeAccount(a)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const input = createAccountSchema.parse(body);

    await connectDB();
    const opening = roundMoney(input.openingBalance, input.currency);
    const acc = await Account.create({
      userId: user._id,
      name: input.name,
      type: input.type,
      currency: input.currency,
      openingBalance: mongoose.Types.Decimal128.fromString(opening),
      currentBalance: mongoose.Types.Decimal128.fromString(opening),
      icon: input.icon,
      color: input.color,
      statementDay: input.type === 'credit_card' ? (input.statementDay ?? null) : null,
      dueDay: input.type === 'credit_card' ? (input.dueDay ?? null) : null,
    });

    if (!user.lastAccountId) {
      await User.updateOne({ _id: user._id }, { $set: { lastAccountId: acc._id } });
    }

    return NextResponse.json({ success: true, account: serializeAccount(acc) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
