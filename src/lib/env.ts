const isProd = process.env.NODE_ENV === 'production';

function getSecret(name: string): string {
  const val = process.env[name]?.trim();
  if (val && val.length >= 32) {
    return val;
  }
  if (isProd) {
    throw new Error(`Missing or weak required environment variable: ${name} (min 32 chars).`);
  }
  // Dev/test deterministic ephemeral secret per process so Next.js HMR stays consistent
  const g = globalThis as unknown as Record<string, string>;
  const key = `__khaata_dev_${name}`;
  if (!g[key]) {
    const crypto = require('crypto') as typeof import('crypto');
    g[key] = crypto.randomBytes(48).toString('hex');
  }
  return g[key];
}

export const env = {
  get nodeEnv() {
    return process.env.NODE_ENV || 'development';
  },
  get isProd() {
    return process.env.NODE_ENV === 'production';
  },
  get appName() {
    return process.env.NEXT_PUBLIC_APP_NAME || 'Khaata';
  },
  get appUrl() {
    return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  },
  get useInMemoryDb() {
    if (process.env.USE_IN_MEMORY_DB === 'true') return true;
    if (!this.isProd && !process.env.MONGODB_URI?.trim()) return true;
    return false;
  },
  isSecureCookie(req?: { headers: { get(name: string): string | null }; url?: string }): boolean {
    if (this.appUrl.startsWith('https://')) return true;
    if (!req) return this.isProd;
    const proto = req.headers.get('x-forwarded-proto');
    if (proto) return proto.split(',')[0].trim() === 'https';
    if (req.url?.startsWith('https://')) return true;
    return false;
  },
  get mongoUri() {
    return process.env.MONGODB_URI?.trim() || '';
  },
  get jwtAccessSecret() {
    return getSecret('JWT_ACCESS_SECRET');
  },
  get jwtRefreshSecret() {
    return getSecret('JWT_REFRESH_SECRET');
  },
  get accessTokenTtl() {
    return process.env.ACCESS_TOKEN_TTL || '15m';
  },
  get refreshTokenTtlDays() {
    const parsed = Number(process.env.REFRESH_TOKEN_TTL_DAYS || '30');
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
  },
  get exchangeRateApiUrl() {
    return (process.env.EXCHANGE_RATE_API_URL || 'https://open.er-api.com/v6/latest').replace(/\/$/, '');
  },
};
