import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models/User';
import { RefreshToken } from '@/models/RefreshToken';
import {
  attachAuthCookies,
  createSession,
  hashPassword,
  recordAudit,
  requireUser,
  verifyPassword,
} from '@/lib/auth';
import { changePasswordSchema } from '@/lib/validators';
import { AppError, handleApiError } from '@/lib/errors';

export async function POST(req: NextRequest) {
  try {
    const authUser = await requireUser(req);
    const body = await req.json();
    const input = changePasswordSchema.parse(body);

    await connectDB();
    const user = await User.findById(authUser._id).select('+passwordHash');
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

    const ok = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppError('Current password is incorrect.', 400, 'INVALID_PASSWORD');
    }

    user.passwordHash = await hashPassword(input.newPassword);
    await user.save();

    // Revoke all previous sessions and issue a fresh one for current device
    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    const session = await createSession(user, req);
    await recordAudit(user._id.toString(), 'password_changed', 'auth', user._id.toString(), 'Password changed', req);

    const res = NextResponse.json({ success: true, message: 'Password updated successfully.' });
    attachAuthCookies(res, session.accessToken, session.refreshToken, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
