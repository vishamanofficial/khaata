import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { VerificationToken } from '@/models/VerificationToken';
import { User } from '@/models/User';
import { hashOpaqueToken } from '@/lib/auth';
import { AppError, handleApiError } from '@/lib/errors';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawToken = String(body?.token || '');
    if (!rawToken || rawToken.length < 16) {
      throw new AppError('Invalid verification token.');
    }

    await connectDB();
    const record = await VerificationToken.findOne({
      tokenHash: hashOpaqueToken(rawToken),
      type: 'email_verify',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      throw new AppError('This verification link is invalid or has expired.', 400, 'INVALID_TOKEN');
    }

    await User.updateOne({ _id: record.userId }, { $set: { emailVerified: true } });
    record.usedAt = new Date();
    await record.save();

    return NextResponse.json({ success: true, message: 'Email verified successfully.' });
  } catch (err) {
    return handleApiError(err);
  }
}
