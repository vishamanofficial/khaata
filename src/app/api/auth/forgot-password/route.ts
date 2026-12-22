import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models/User';
import { VerificationToken } from '@/models/VerificationToken';
import { generateOpaqueToken, hashOpaqueToken } from '@/lib/auth';
import { forgotPasswordSchema } from '@/lib/validators';
import { handleApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { sendPasswordResetEmail } from '@/lib/mailer';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(req, 'auth:forgot', 5, 15 * 60 * 1000);
    const body = await req.json();
    const input = forgotPasswordSchema.parse(body);

    await connectDB();
    const user = await User.findOne({ email: input.email });

    // Always return uniform success message to prevent email enumeration
    if (user) {
      await VerificationToken.updateMany(
        { userId: user._id, type: 'password_reset', usedAt: null },
        { $set: { usedAt: new Date() } }
      );
      const rawToken = generateOpaqueToken();
      await VerificationToken.create({
        userId: user._id,
        tokenHash: hashOpaqueToken(rawToken),
        type: 'password_reset',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
      });
      await sendPasswordResetEmail(user.email, user.name, rawToken).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: 'If an account matches that email, a password reset link has been sent.',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
