import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models/User';
import { VerificationToken } from '@/models/VerificationToken';
import {
  attachAuthCookies,
  createSession,
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  recordAudit,
  serializeUser,
} from '@/lib/auth';
import { registerSchema } from '@/lib/validators';
import { ConflictError, handleApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { ensureDefaultCategories } from '@/services/workspace';
import { sendVerificationEmail } from '@/lib/mailer';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(req, 'auth:register', 10, 15 * 60 * 1000);
    const body = await req.json();
    const input = registerSchema.parse(body);

    await connectDB();
    const exists = await User.findOne({ email: input.email });
    if (exists) {
      throw new ConflictError('An account with this email already exists.');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
      baseCurrency: 'INR',
      timezone: 'Asia/Kolkata',
      dateFormat: 'DD/MM/YYYY',
      emailVerified: false,
      onboardingCompleted: false,
    });

    await ensureDefaultCategories(user._id);

    // Issue email verification token
    const rawVerify = generateOpaqueToken();
    await VerificationToken.create({
      userId: user._id,
      tokenHash: hashOpaqueToken(rawVerify),
      type: 'email_verify',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    await sendVerificationEmail(user.email, user.name, rawVerify).catch(() => {});

    const session = await createSession(user, req);
    await recordAudit(user._id.toString(), 'register', 'user', user._id.toString(), 'Account created', req);

    const res = NextResponse.json(
      { success: true, user: serializeUser(user) },
      { status: 201 }
    );
    attachAuthCookies(res, session.accessToken, session.refreshToken, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
