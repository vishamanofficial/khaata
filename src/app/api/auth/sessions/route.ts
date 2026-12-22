import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { RefreshToken } from '@/models/RefreshToken';
import { hashOpaqueToken, REFRESH_COOKIE_NAME, requireUser } from '@/lib/auth';
import { handleApiError, NotFoundError } from '@/lib/errors';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();
    const currentRefresh = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
    const currentHash = currentRefresh ? hashOpaqueToken(currentRefresh) : '';

    const sessions = await RefreshToken.find({
      userId: user._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .sort({ lastUsedAt: -1 })
      .lean();

    return NextResponse.json({
      success: true,
      sessions: sessions.map((s) => ({
        id: s._id.toString(),
        deviceName: s.deviceName,
        ipAddress: s.ipAddress,
        createdAt: s.createdAt.toISOString(),
        lastUsedAt: s.lastUsedAt.toISOString(),
        isCurrent: Boolean(currentHash && s.tokenHash === currentHash),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const id = req.nextUrl.searchParams.get('id');
    await connectDB();

    if (id === 'all') {
      const currentRefresh = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
      const currentHash = currentRefresh ? hashOpaqueToken(currentRefresh) : '';
      await RefreshToken.updateMany(
        { userId: user._id, revokedAt: null, ...(currentHash ? { tokenHash: { $ne: currentHash } } : {}) },
        { $set: { revokedAt: new Date() } }
      );
      return NextResponse.json({ success: true, message: 'Signed out from all other devices.' });
    }

    if (!id) throw new NotFoundError('Session ID required');
    const updated = await RefreshToken.updateOne(
      { _id: id, userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    if (updated.matchedCount === 0) throw new NotFoundError('Session not found');

    return NextResponse.json({ success: true, message: 'Session revoked.' });
  } catch (err) {
    return handleApiError(err);
  }
}
