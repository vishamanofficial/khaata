import { NextRequest, NextResponse } from 'next/server';
import {
  attachAuthCookies,
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  rotateRefreshToken,
  serializeUser,
} from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(req, 'auth:refresh', 60, 15 * 60 * 1000);
    const rawRefresh = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
    if (!rawRefresh) {
      const res = NextResponse.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'No refresh token' } },
        { status: 401 }
      );
      clearAuthCookies(res, req);
      return res;
    }

    const rotated = await rotateRefreshToken(rawRefresh, req);
    if (!rotated) {
      const res = NextResponse.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Session expired. Please sign in again.' } },
        { status: 401 }
      );
      clearAuthCookies(res, req);
      return res;
    }

    const res = NextResponse.json({ success: true, user: serializeUser(rotated.user) });
    attachAuthCookies(res, rotated.accessToken, rotated.refreshToken, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
