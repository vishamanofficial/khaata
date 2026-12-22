import type { AccountDTO, CategoryDTO } from './types';

export interface ParsedEntry {
  type: 'expense' | 'income';
  amount: string;
  accountId?: string;
  categoryId?: string;
  description: string;
}

const INCOME_KEYWORDS = /\b(received|credited|credit|salary|paid me|earned|refund|cashback|dividend|interest|bonus|freelance|income|got|deposited)\b/i;
const EXPENSE_KEYWORDS = /\b(paid|debited|debit|sent|spent|bought|ordered|purchase|bill|rent|fuel|coffee|lunch|dinner|breakfast|grocery|groceries|uber|ola|metro|cab|upi|imps|neft|txn)\b/i;

/**
 * Safely evaluate simple arithmetic expressions like "180+65+40" or "500-45" or "250*2".
 * No eval/Function used.
 */
export function evaluateSimpleExpression(expr: string): string | null {
  const cleaned = expr.replace(/,/g, '').replace(/\s+/g, '');
  if (!/^\d+(\.\d+)?([+\-*/]\d+(\.\d+)?)+$/.test(cleaned)) return null;

  // Tokenize numbers and operators
  const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/]/g);
  if (!tokens || tokens.length < 3) return null;

  // First pass: * and /
  const pass1: Array<number | string> = [parseFloat(tokens[0])];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const next = parseFloat(tokens[i + 1]);
    if (!Number.isFinite(next)) return null;
    if (op === '*') {
      const prev = pass1.pop() as number;
      pass1.push(prev * next);
    } else if (op === '/') {
      if (next === 0) return null;
      const prev = pass1.pop() as number;
      pass1.push(prev / next);
    } else {
      pass1.push(op, next);
    }
  }

  // Second pass: + and -
  let result = pass1[0] as number;
  for (let i = 1; i < pass1.length; i += 2) {
    const op = pass1[i];
    const next = pass1[i + 1] as number;
    result = op === '+' ? result + next : result - next;
  }

  if (!Number.isFinite(result) || result <= 0) return null;
  return result.toFixed(2).replace(/\.00$/, '');
}

/**
 * Extract merchant from common Indian Bank / UPI SMS alerts.
 */
function extractSmsMerchant(text: string): string | null {
  const patterns = [
    /\b(?:paid\s+to|sent\s+to|to)\s+([A-Za-z0-9&.\-\s]{2,32}?)(?:\s+(?:via|on|using|from|ref|upi|a\/c|acct|\.)|$)/i,
    /\b(?:at)\s+([A-Za-z0-9&.\-\s]{2,32}?)(?:\s+(?:on|via|for|ref|using|\.)|$)/i,
    /\b(?:from)\s+([A-Za-z0-9&.\-\s]{2,32}?)(?:\s+(?:via|on|ref|to|upi|\.)|$)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const cleaned = m[1].trim();
      if (cleaned && !/^(rs|inr|usd|eur|your|account|a\/c)$/i.test(cleaned)) {
        return cleaned;
      }
    }
  }
  return null;
}

export function parseNaturalEntry(
  rawText: string,
  accounts: AccountDTO[],
  categories: CategoryDTO[]
): ParsedEntry | null {
  const text = rawText.trim();
  if (!text) return null;

  // Prefer currency-prefixed amounts (great for bank SMS containing account digits or dates)
  const currencyAmountMatch = text.match(
    /(?:₹|rs\.?|inr|\$|usd|eur|€|£)\s*(\d+(?:,\d{2,3})*(?:\.\d{1,2})?)/i
  );
  const fallbackAmountMatch = text.match(/(?:^|\s)(\d+(?:,\d{2,3})*(?:\.\d{1,2})?)(?=\s|$|[.,])/);
  const amountMatch = currencyAmountMatch || fallbackAmountMatch;
  if (!amountMatch) return null;
  const amount = amountMatch[1].replace(/,/g, '');

  const lower = text.toLowerCase();
  const isCredited = /\b(credited|received|refund|cashback|salary|deposited|paid me)\b/i.test(text);
  const isDebited = /\b(debited|paid|spent|bought|ordered|sent|purchase)\b/i.test(text);
  let type: 'expense' | 'income' = 'expense';
  if (isCredited && !isDebited) {
    type = 'income';
  } else if (INCOME_KEYWORDS.test(text) && !EXPENSE_KEYWORDS.test(text.split(amountMatch[0])[0] || '')) {
    type = 'income';
  }

  // Match account by name token or bank keyword in SMS
  const matchedAccount = accounts.find((a) => {
    const accLower = a.name.toLowerCase();
    const words = accLower.split(/\s+/).filter((w) => w.length >= 3);
    return lower.includes(accLower) || words.some((w) => lower.includes(w));
  });

  // Match category by name token or common merchant hints
  const eligibleCats = categories.filter((c) => !c.isArchived && c.type === type);
  const merchantHints: Record<string, string[]> = {
    food: ['swiggy', 'zomato', 'coffee', 'starbucks', 'dinner', 'lunch', 'breakfast', 'cafe', 'restaurant', 'pizza', 'burger', 'tea', 'chai'],
    groceries: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'grocery', 'groceries', 'milk', 'veggies'],
    transport: ['uber', 'ola', 'rapido', 'metro', 'fuel', 'petrol', 'diesel', 'cab', 'auto', 'irctc', 'flight'],
    shopping: ['amazon', 'flipkart', 'myntra', 'ajio', 'mall', 'clothes'],
    bills: ['electricity', 'jio', 'airtel', 'wifi', 'broadband', 'recharge', 'gas', 'water', 'bill'],
    entertainment: ['netflix', 'spotify', 'hotstar', 'prime', 'movie', 'bookmyshow', 'pvr', 'inox'],
    health: ['pharmacy', 'apollo', 'doctor', 'hospital', 'medicine', '1mg', 'gym'],
  };

  let matchedCategory = eligibleCats.find((c) => {
    const words = c.name.toLowerCase().split(/[\s&]+/).filter((w) => w.length >= 3);
    return lower.includes(c.name.toLowerCase()) || words.some((w) => lower.includes(w));
  });

  if (!matchedCategory && type === 'expense') {
    for (const [hintKey, keywords] of Object.entries(merchantHints)) {
      if (keywords.some((k) => lower.includes(k))) {
        matchedCategory = eligibleCats.find((c) => c.name.toLowerCase().includes(hintKey));
        if (matchedCategory) break;
      }
    }
  }

  // Extract clean description (SMS merchant preferred when present)
  const smsMerchant = extractSmsMerchant(text);
  let description = smsMerchant
    ? smsMerchant
    : text
        .replace(amountMatch[0], '')
        .replace(/\b(paid|spent|bought|ordered|received|got|earned|debited|credited|for|from|via|using|on|in|to|rs\.?|inr|usd|eur|upi|a\/c|acct|ref|avl|bal)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

  if (matchedAccount && !smsMerchant) {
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
