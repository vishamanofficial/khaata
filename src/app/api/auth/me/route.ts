import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import {
  clearAuthCookies,
  recordAudit,
  requireUser,
  serializeUser,
} from '@/lib/auth';
import { updateProfileSchema } from '@/lib/validators';
import { handleApiError } from '@/lib/errors';
import { Account } from '@/models/Account';
import { Category } from '@/models/Category';
import { Transaction } from '@/models/Transaction';
import { Budget } from '@/models/Budget';
import { RefreshToken } from '@/models/RefreshToken';
import { VerificationToken } from '@/models/VerificationToken';
import { User } from '@/models/User';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    return NextResponse.json({ success: true, user: serializeUser(user) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const input = updateProfileSchema.parse(body);

    if (input.name !== undefined) user.name = input.name;
    if (input.baseCurrency !== undefined) user.baseCurrency = input.baseCurrency;
    if (input.timezone !== undefined) user.timezone = input.timezone;
    if (input.dateFormat !== undefined) user.dateFormat = input.dateFormat;

    await user.save();
    await recordAudit(user._id.toString(), 'profile_updated', 'user', user._id.toString(), 'Updated profile', req);

    return NextResponse.json({ success: true, user: serializeUser(user) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();
    const uid = user._id;

    await Promise.all([
      Transaction.deleteMany({ userId: uid }),
      Budget.deleteMany({ userId: uid }),
      Account.deleteMany({ userId: uid }),
      Category.deleteMany({ userId: uid }),
      RefreshToken.deleteMany({ userId: uid }),
      VerificationToken.deleteMany({ userId: uid }),
      User.deleteOne({ _id: uid }),
    ]);

    const res = NextResponse.json({ success: true, message: 'Account permanently deleted.' });
    clearAuthCookies(res, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
