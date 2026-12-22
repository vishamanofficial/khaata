import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Account } from '@/models/Account';
import { requireUser, serializeUser } from '@/lib/auth';
import { onboardingSchema } from '@/lib/validators';
import { handleApiError } from '@/lib/errors';
import { ensureDefaultCategories } from '@/services/workspace';
import { serializeAccount } from '@/services/ledger';
import { roundMoney } from '@/lib/money';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const input = onboardingSchema.parse(body);

    await connectDB();
    user.name = input.name;
    user.baseCurrency = input.baseCurrency;
    user.timezone = input.timezone;
    user.dateFormat = input.dateFormat;
    user.onboardingCompleted = true;

    await ensureDefaultCategories(user._id);

    let createdAccount = null;
    if (input.initialAccount && input.initialAccount.name) {
      const currency = (input.initialAccount.currency || input.baseCurrency).toUpperCase();
      const opening = roundMoney(input.initialAccount.openingBalance || '0', currency);
      const acc = await Account.create({
        userId: user._id,
        name: input.initialAccount.name,
        type: input.initialAccount.type,
        currency,
        openingBalance: mongoose.Types.Decimal128.fromString(opening),
        currentBalance: mongoose.Types.Decimal128.fromString(opening),
        icon: input.initialAccount.type === 'cash' ? 'banknote' : 'landmark',
        color: input.initialAccount.color || '#0F766E',
      });
      user.lastAccountId = acc._id;
      createdAccount = serializeAccount(acc);
    }

    await user.save();

    return NextResponse.json({
      success: true,
      user: serializeUser(user),
      account: createdAccount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
