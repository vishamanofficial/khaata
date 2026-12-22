import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models/User';
import {
  attachAuthCookies,
  createSession,
  recordAudit,
  serializeUser,
  verifyPassword,
} from '@/lib/auth';
import { loginSchema } from '@/lib/validators';
import { handleApiError, UnauthorizedError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(req, 'auth:login', 20, 15 * 60 * 1000);
    const body = await req.json();
    const input = loginSchema.parse(body);

    await connectDB();
    const user = await User.findOne({ email: input.email }).select('+passwordHash');
    if (!user || !user.passwordHash) {
      throw new UnauthorizedError('Invalid email or password.');
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      await recordAudit(user._id.toString(), 'login_failed', 'auth', user._id.toString(), 'Invalid password', req);
      throw new UnauthorizedError('Invalid email or password.');
    }

    const session = await createSession(user, req);
    await recordAudit(user._id.toString(), 'login', 'auth', session.sessionId, 'User signed in', req);

    const res = NextResponse.json({ success: true, user: serializeUser(user) });
    attachAuthCookies(res, session.accessToken, session.refreshToken, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
