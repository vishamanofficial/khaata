import type { AccountDTO, CategoryDTO } from './types';

export interface ParsedEntry {
  type: 'expense' | 'income';
  amount: string;
  accountId?: string;
  categoryId?: string;
  description: string;
}

const INCOME_KEYWORDS = /\b(received|salary|paid me|earned|refund|cashback|dividend|interest|bonus|freelance|income|got)\b/i;
const EXPENSE_KEYWORDS = /\b(paid|spent|bought|ordered|purchase|bill|rent|fuel|coffee|lunch|dinner|breakfast|grocery|groceries|uber|ola|metro|cab)\b/i;

export function parseNaturalEntry(
  rawText: string,
  accounts: AccountDTO[],
  categories: CategoryDTO[]
): ParsedEntry | null {
  const text = rawText.trim();
  if (!text) return null;

  const amountMatch = text.match(/(?:₹|rs\.?|inr|\$|usd|eur|€|£)?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/i);
  if (!amountMatch) return null;
  const amount = amountMatch[1].replace(/,/g, '');

  const isIncome = INCOME_KEYWORDS.test(text) && !EXPENSE_KEYWORDS.test(text.split(amountMatch[0])[0] || '');
  const type: 'expense' | 'income' = isIncome ? 'income' : 'expense';

  const lower = text.toLowerCase();

  // Match account by name token
  const matchedAccount = accounts.find((a) => {
    const words = a.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
    return lower.includes(a.name.toLowerCase()) || words.some((w) => lower.includes(w));
  });

  // Match category by name token
  const eligibleCats = categories.filter((c) => !c.isArchived && c.type === type);
  const matchedCategory = eligibleCats.find((c) => {
    const words = c.name.toLowerCase().split(/[\s&]+/).filter((w) => w.length >= 3);
    return lower.includes(c.name.toLowerCase()) || words.some((w) => lower.includes(w));
  });

  // Clean description
  let description = text
    .replace(amountMatch[0], '')
    .replace(/\b(paid|spent|bought|ordered|received|got|earned|for|from|via|using|on|in|to|rs\.?|inr|usd|eur)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (matchedAccount) {
    description = description.replace(new RegExp(matchedAccount.name, 'gi'), '').trim();
  }
  if (description) {
    description = description.charAt(0).toUpperCase() + description.slice(1);
  }

  return {
    type,
    amount,
    accountId: matchedAccount?.id,
    categoryId: matchedCategory?.id,
    description: description.slice(0, 80),
  };
}
