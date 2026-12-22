import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { RefreshToken } from '@/models/RefreshToken';
import {
  clearAuthCookies,
  hashOpaqueToken,
  REFRESH_COOKIE_NAME,
} from '@/lib/auth';
import { handleApiError } from '@/lib/errors';

export async function POST(req: NextRequest) {
  try {
    const rawRefresh = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
    if (rawRefresh) {
      await connectDB();
      await RefreshToken.updateOne(
        { tokenHash: hashOpaqueToken(rawRefresh), revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    const res = NextResponse.json({ success: true });
    clearAuthCookies(res, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
