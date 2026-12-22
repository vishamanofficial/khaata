import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { VerificationToken } from '@/models/VerificationToken';
import { RefreshToken } from '@/models/RefreshToken';
import { User } from '@/models/User';
import { clearAuthCookies, hashOpaqueToken, hashPassword, recordAudit } from '@/lib/auth';
import { resetPasswordSchema } from '@/lib/validators';
import { AppError, handleApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(req, 'auth:reset', 10, 15 * 60 * 1000);
    const body = await req.json();
    const input = resetPasswordSchema.parse(body);

    await connectDB();
    const record = await VerificationToken.findOne({
      tokenHash: hashOpaqueToken(input.token),
      type: 'password_reset',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      throw new AppError('This reset link is invalid or has expired.', 400, 'INVALID_TOKEN');
    }

    const passwordHash = await hashPassword(input.password);
    await User.updateOne({ _id: record.userId }, { $set: { passwordHash } });
    record.usedAt = new Date();
    await record.save();

    // Revoke all existing sessions after password reset
    await RefreshToken.updateMany(
      { userId: record.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await recordAudit(record.userId.toString(), 'password_reset', 'auth', record.userId.toString(), 'Password reset', req);

    const res = NextResponse.json({
      success: true,
      message: 'Password updated. Please sign in with your new password.',
    });
    clearAuthCookies(res, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
