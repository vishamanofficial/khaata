import Decimal from 'decimal.js';

// Configure high-precision decimal math for all monetary calculations
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export interface CurrencyMeta {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2 },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', decimals: 2 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', decimals: 2 },
];

export const CURRENCY_MAP = new Map(SUPPORTED_CURRENCIES.map((c) => [c.code, c]));

export function getCurrencyMeta(code: string): CurrencyMeta {
  const upper = (code || 'INR').toUpperCase();
  return CURRENCY_MAP.get(upper) || { code: upper, name: upper, symbol: upper, decimals: 2 };
}

export type MoneyInput = string | number | Decimal | { toString(): string };

export function toDecimal(value: MoneyInput): Decimal {
  if (value instanceof Decimal) return value;
  const str = String(value ?? '0').trim();
  if (!str) return new Decimal(0);
  const d = new Decimal(str);
  if (!d.isFinite()) {
    throw new Error(`Invalid monetary value: ${str}`);
  }
  return d;
}

export function roundMoney(value: MoneyInput, currency = 'INR'): string {
  const decimals = getCurrencyMeta(currency).decimals;
  return toDecimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
}

export function roundRate(value: MoneyInput): string {
  return toDecimal(value).toDecimalPlaces(8, Decimal.ROUND_HALF_UP).toFixed(8);
}

export function addMoney(a: MoneyInput, b: MoneyInput, currency = 'INR'): string {
  return roundMoney(toDecimal(a).plus(toDecimal(b)), currency);
}

export function subMoney(a: MoneyInput, b: MoneyInput, currency = 'INR'): string {
  return roundMoney(toDecimal(a).minus(toDecimal(b)), currency);
}

export function mulRate(amount: MoneyInput, rate: MoneyInput, targetCurrency = 'INR'): string {
  return roundMoney(toDecimal(amount).times(toDecimal(rate)), targetCurrency);
}

export function negateMoney(amount: MoneyInput, currency = 'INR'): string {
  return roundMoney(toDecimal(amount).negated(), currency);
}

export function compareMoney(a: MoneyInput, b: MoneyInput): number {
  return toDecimal(a).comparedTo(toDecimal(b));
}

export function isPositiveMoney(a: MoneyInput): boolean {
  return toDecimal(a).gt(0);
}

export function moneyPercentage(part: MoneyInput, total: MoneyInput): number {
  const t = toDecimal(total);
  if (t.lte(0)) return 0;
  return Number(toDecimal(part).div(t).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toString());
}

export function formatCurrency(amount: MoneyInput, currency = 'INR'): string {
  const meta = getCurrencyMeta(currency);
  const num = Number(roundMoney(amount, currency));
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: meta.code,
      minimumFractionDigits: meta.decimals,
      maximumFractionDigits: meta.decimals,
    }).format(num);
  } catch {
    return `${meta.symbol} ${roundMoney(amount, currency)}`;
  }
}

export function toNumber(value: MoneyInput, decimals = 2): number {
  return Number(toDecimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toString());
}
