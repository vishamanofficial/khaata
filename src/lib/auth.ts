import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { env } from './env';
import { connectDB } from './db';
import { User, IUser } from '@/models/User';
import { RefreshToken } from '@/models/RefreshToken';
import { AuditLog } from '@/models/AuditLog';
import { UnauthorizedError } from './errors';
import { getClientIp } from './rate-limit';

export const ACCESS_COOKIE_NAME = 'khaata_access';
export const REFRESH_COOKIE_NAME = 'khaata_refresh';

const ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes

export interface AuthUserDTO {
  id: string;
  name: string;
  email: string;
  baseCurrency: string;
  timezone: string;
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  emailVerified: boolean;
  onboardingCompleted: boolean;
  lastAccountId?: string;
  lastExpenseCategoryId?: string;
  lastIncomeCategoryId?: string;
}

export function serializeUser(user: IUser): AuthUserDTO {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    baseCurrency: user.baseCurrency,
    timezone: user.timezone,
    dateFormat: user.dateFormat,
    emailVerified: user.emailVerified,
    onboardingCompleted: user.onboardingCompleted,
    lastAccountId: user.lastAccountId?.toString(),
    lastExpenseCategoryId: user.lastExpenseCategoryId?.toString(),
    lastIncomeCategoryId: user.lastIncomeCategoryId?.toString(),
  };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(40).toString('hex');
}

export function signAccessToken(user: { _id: { toString(): string }; email: string }): string {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, typ: 'access' },
    env.jwtAccessSecret,
    { expiresIn: ACCESS_TTL_SECONDS }
  );
}

export function verifyAccessToken(token: string): { sub: string; email: string } | null {
  try {
    const payload = jwt.verify(token, env.jwtAccessSecret) as {
      sub?: string;
      email?: string;
      typ?: string;
    };
    if (!payload.sub || payload.typ !== 'access') return null;
    return { sub: payload.sub, email: payload.email || '' };
  } catch {
    return null;
  }
}

export function parseDeviceName(userAgent: string): string {
  if (/iPhone/i.test(userAgent)) return 'iPhone';
  if (/iPad/i.test(userAgent)) return 'iPad';
  if (/Android/i.test(userAgent)) return 'Android Device';
  if (/Macintosh|Mac OS/i.test(userAgent)) return 'Mac';
  if (/Windows/i.test(userAgent)) return 'Windows PC';
  if (/Linux/i.test(userAgent)) return 'Linux PC';
  return 'Web Browser';
}

export function attachAuthCookies(
  res: NextResponse,
  accessToken: string,
  refreshToken: string,
  req?: NextRequest | Request
): void {
  const secure = env.isSecureCookie(req);
  res.cookies.set(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: ACCESS_TTL_SECONDS,
  });
  res.cookies.set(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60,
  });
}

export function clearAuthCookies(res: NextResponse, req?: NextRequest | Request): void {
  const secure = env.isSecureCookie(req);
  res.cookies.set(ACCESS_COOKIE_NAME, '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set(REFRESH_COOKIE_NAME, '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function createSession(
  user: IUser,
  req: NextRequest | Request,
  existingFamilyId?: string
): Promise<{ accessToken: string; refreshToken: string; sessionId: string }> {
  await connectDB();
  const userAgent = req.headers.get('user-agent') || '';
  const ipAddress = getClientIp(req);
  const rawRefresh = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawRefresh);
  const familyId = existingFamilyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  const doc = await RefreshToken.create({
    userId: user._id,
    tokenHash,
    familyId,
    deviceName: parseDeviceName(userAgent),
    userAgent: userAgent.slice(0, 400),
    ipAddress: ipAddress.slice(0, 100),
    expiresAt,
    lastUsedAt: new Date(),
  });

  return {
    accessToken: signAccessToken(user),
    refreshToken: rawRefresh,
    sessionId: doc._id.toString(),
  };
}

export async function rotateRefreshToken(
  rawRefreshToken: string,
  req: NextRequest | Request
): Promise<{ user: IUser; accessToken: string; refreshToken: string } | null> {
  await connectDB();
  const oldHash = hashOpaqueToken(rawRefreshToken);
  const existing = await RefreshToken.findOne({ tokenHash: oldHash });

  if (!existing) return null;

  // Reuse detection: if already revoked, revoke entire family to protect account
  if (existing.revokedAt) {
    await RefreshToken.updateMany(
      { familyId: existing.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    return null;
  }

  if (existing.expiresAt.getTime() <= Date.now()) {
    existing.revokedAt = new Date();
    await existing.save();
    return null;
  }

  const user = await User.findById(existing.userId);
  if (!user) return null;

  const newSession = await createSession(user, req, existing.familyId);
  existing.revokedAt = new Date();
  existing.replacedByTokenHash = hashOpaqueToken(newSession.refreshToken);
  existing.lastUsedAt = new Date();
  await existing.save();

  return {
    user,
    accessToken: newSession.accessToken,
    refreshToken: newSession.refreshToken,
  };
}

export async function getAuthUserFromRequest(req: NextRequest | Request): Promise<IUser | null> {
  let token: string | undefined;

  if ('cookies' in req && typeof req.cookies?.get === 'function') {
    token = req.cookies.get(ACCESS_COOKIE_NAME)?.value;
  } else {
    const cookieHeader = req.headers.get('cookie') || '';
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${ACCESS_COOKIE_NAME}=([^;]+)`));
    if (match) token = decodeURIComponent(match[1]);
  }

  if (!token) return null;
  const payload = verifyAccessToken(token);
  if (!payload) return null;

  await connectDB();
  const user = await User.findById(payload.sub);
  return user || null;
}

export async function requireUser(req: NextRequest | Request): Promise<IUser> {
  const user = await getAuthUserFromRequest(req);
  if (!user) {
    throw new UnauthorizedError('Please sign in to continue.');
  }
  return user;
}

export async function getServerUser(): Promise<IUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ACCESS_COOKIE_NAME)?.value;
    if (!token) return null;
    const payload = verifyAccessToken(token);
    if (!payload) return null;
    await connectDB();
    return await User.findById(payload.sub);
  } catch {
    return null;
  }
}

export async function recordAudit(
  userId: string | null,
  action: string,
  resource: string,
  resourceId = '',
  details = '',
  req?: NextRequest | Request
): Promise<void> {
  try {
    await connectDB();
    await AuditLog.create({
      userId: userId || null,
      action,
      resource,
      resourceId,
      details: details.slice(0, 500),
      ipAddress: req ? getClientIp(req).slice(0, 100) : '',
      userAgent: req ? (req.headers.get('user-agent') || '').slice(0, 400) : '',
    });
  } catch {
    // Non-blocking audit log
  }
}
