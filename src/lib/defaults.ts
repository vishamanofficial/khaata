export interface DefaultCategory {
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  sortOrder: number;
}

export const DEFAULT_EXPENSE_CATEGORIES: DefaultCategory[] = [
  { name: 'Food & Dining', type: 'expense', icon: 'utensils', color: '#E05A47', sortOrder: 1 },
  { name: 'Groceries', type: 'expense', icon: 'shopping-basket', color: '#3E8E7E', sortOrder: 2 },
  { name: 'Transportation', type: 'expense', icon: 'car', color: '#3B82F6', sortOrder: 3 },
  { name: 'Shopping', type: 'expense', icon: 'shopping-bag', color: '#8B5CF6', sortOrder: 4 },
  { name: 'Rent', type: 'expense', icon: 'home', color: '#0F172A', sortOrder: 5 },
  { name: 'Utilities', type: 'expense', icon: 'zap', color: '#F59E0B', sortOrder: 6 },
  { name: 'Entertainment', type: 'expense', icon: 'film', color: '#EC4899', sortOrder: 7 },
  { name: 'Healthcare', type: 'expense', icon: 'heart-pulse', color: '#EF4444', sortOrder: 8 },
  { name: 'Education', type: 'expense', icon: 'graduation-cap', color: '#0EA5E9', sortOrder: 9 },
  { name: 'Travel', type: 'expense', icon: 'plane', color: '#14B8A6', sortOrder: 10 },
  { name: 'Subscriptions', type: 'expense', icon: 'repeat', color: '#6366F1', sortOrder: 11 },
  { name: 'Personal Care', type: 'expense', icon: 'sparkles', color: '#D946EF', sortOrder: 12 },
  { name: 'Other', type: 'expense', icon: 'tag', color: '#64748B', sortOrder: 13 },
];

export const DEFAULT_INCOME_CATEGORIES: DefaultCategory[] = [
  { name: 'Salary', type: 'income', icon: 'briefcase', color: '#10B981', sortOrder: 1 },
  { name: 'Freelancing', type: 'income', icon: 'laptop', color: '#059669', sortOrder: 2 },
  { name: 'Business', type: 'income', icon: 'building-2', color: '#047857', sortOrder: 3 },
  { name: 'Investment', type: 'income', icon: 'trending-up', color: '#0D9488', sortOrder: 4 },
  { name: 'Interest', type: 'income', icon: 'percent', color: '#0891B2', sortOrder: 5 },
  { name: 'Gifts', type: 'income', icon: 'gift', color: '#22C55E', sortOrder: 6 },
  { name: 'Other', type: 'income', icon: 'plus-circle', color: '#64748B', sortOrder: 7 },
];

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export const DATE_FORMATS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (22/12/2026)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (12/22/2026)' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (2026-12-22)' },
];

export const ACCOUNT_TYPES = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank Account' },
  { value: 'savings', label: 'Savings' },
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'wallet', label: 'Digital Wallet' },
  { value: 'other', label: 'Other' },
] as const;

export const FALLBACK_EXCHANGE_RATES_USD: Record<string, number> = {
  USD: 1,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
  AED: 3.6725,
  CAD: 1.4,
  AUD: 1.54,
  SGD: 1.34,
  JPY: 154.0,
  CHF: 0.88,
  SAR: 3.75,
};
