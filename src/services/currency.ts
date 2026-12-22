import mongoose from 'mongoose';
import Decimal from 'decimal.js';
import { ExchangeRate } from '@/models/ExchangeRate';
import { connectDB } from '@/lib/db';
import { env } from '@/lib/env';
import { FALLBACK_EXCHANGE_RATES_USD } from '@/lib/defaults';
import { roundRate, toDecimal } from '@/lib/money';

export interface ResolvedRate {
  rate: string;
  provider: string;
  timestamp: Date;
  isManual: boolean;
}

function todayKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

function computeFallbackRate(from: string, to: string): string | null {
  const f = FALLBACK_EXCHANGE_RATES_USD[from];
  const t = FALLBACK_EXCHANGE_RATES_USD[to];
  if (!f || !t) return null;
  return roundRate(toDecimal(t).div(toDecimal(f)));
}

export async function fetchAndCacheRates(baseCurrency: string): Promise<Record<string, number> | null> {
  const base = baseCurrency.toUpperCase();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${env.exchangeRateApiUrl}/${encodeURIComponent(base)}`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (!data?.rates || typeof data.rates !== 'object') return null;

    await connectDB();
    const dk = todayKey();
    const now = new Date();
    const ops = Object.entries(data.rates)
      .filter(([, val]) => typeof val === 'number' && Number.isFinite(val) && val > 0)
      .map(([target, val]) => ({
        updateOne: {
          filter: { baseCurrency: base, targetCurrency: target.toUpperCase(), dateKey: dk },
          update: {
            $set: {
              rate: mongoose.Types.Decimal128.fromString(roundRate(val)),
              provider: 'open.er-api.com',
              fetchedAt: now,
            },
          },
          upsert: true,
        },
      }));

    if (ops.length > 0) {
      await ExchangeRate.bulkWrite(ops, { ordered: false });
    }
    return data.rates;
  } catch {
    return null;
  }
}

export async function getExchangeRate(
  fromCurrency: string,
  toCurrency: string,
  manualOverride?: string | number | null
): Promise<ResolvedRate> {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();

  if (from === to) {
    return {
      rate: '1.00000000',
      provider: 'same-currency',
      timestamp: new Date(),
      isManual: false,
    };
  }

  if (manualOverride !== undefined && manualOverride !== null && String(manualOverride).trim() !== '') {
    const manual = toDecimal(manualOverride);
    if (manual.lte(0)) {
      throw new Error('Manual exchange rate must be greater than zero.');
    }
    return {
      rate: roundRate(manual),
      provider: 'manual',
      timestamp: new Date(),
      isManual: true,
    };
  }

  await connectDB();
  const dk = todayKey();

  // 1. Check today's cached direct rate
  const cachedDirect = await ExchangeRate.findOne({
    baseCurrency: from,
    targetCurrency: to,
    dateKey: dk,
  }).lean();
  if (cachedDirect) {
    return {
      rate: roundRate(cachedDirect.rate.toString()),
      provider: cachedDirect.provider,
      timestamp: cachedDirect.fetchedAt,
      isManual: false,
    };
  }

  // 2. Fetch fresh rates from backend provider
  const liveRates = await fetchAndCacheRates(from);
  if (liveRates && typeof liveRates[to] === 'number' && liveRates[to] > 0) {
    return {
      rate: roundRate(liveRates[to]),
      provider: 'open.er-api.com',
      timestamp: new Date(),
      isManual: false,
    };
  }

  // 3. Check latest historical cached rate
  const latestCached = await ExchangeRate.findOne({
    baseCurrency: from,
    targetCurrency: to,
  })
    .sort({ fetchedAt: -1 })
    .lean();
  if (latestCached) {
    return {
      rate: roundRate(latestCached.rate.toString()),
      provider: `${latestCached.provider}-cached`,
      timestamp: latestCached.fetchedAt,
      isManual: false,
    };
  }

  // 4. Deterministic fallback cross-rate (explicitly labeled so user knows)
  const fallback = computeFallbackRate(from, to);
  if (fallback) {
    return {
      rate: fallback,
      provider: 'fallback-reference',
      timestamp: new Date(),
      isManual: false,
    };
  }

  throw new Error(`No exchange rate available for ${from} → ${to}. Please provide a manual rate.`);
}

export async function getRatesTable(baseCurrency: string): Promise<{
  baseCurrency: string;
  rates: Record<string, string>;
  provider: string;
  fetchedAt: string;
}> {
  const base = baseCurrency.toUpperCase();
  await connectDB();
  const dk = todayKey();

  let docs = await ExchangeRate.find({ baseCurrency: base, dateKey: dk }).lean();
  if (docs.length === 0) {
    await fetchAndCacheRates(base);
    docs = await ExchangeRate.find({ baseCurrency: base, dateKey: dk }).lean();
  }

  if (docs.length > 0) {
    const rates: Record<string, string> = {};
    for (const d of docs) {
      rates[d.targetCurrency] = new Decimal(d.rate.toString()).toDecimalPlaces(6).toString();
    }
    rates[base] = '1';
    return {
      baseCurrency: base,
      rates,
      provider: docs[0].provider,
      fetchedAt: docs[0].fetchedAt.toISOString(),
    };
  }

  const rates: Record<string, string> = {};
  for (const code of Object.keys(FALLBACK_EXCHANGE_RATES_USD)) {
    const r = computeFallbackRate(base, code);
    if (r) rates[code] = new Decimal(r).toDecimalPlaces(6).toString();
  }
  return {
    baseCurrency: base,
    rates,
    provider: 'fallback-reference',
    fetchedAt: new Date().toISOString(),
  };
}
