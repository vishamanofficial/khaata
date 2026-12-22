import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Transaction } from '@/models/Transaction';
import { Account } from '@/models/Account';
import { Category } from '@/models/Category';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { serializeTransaction } from '@/services/ledger';

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();

    const [txs, accounts, categories] = await Promise.all([
      Transaction.find({ userId: user._id }).sort({ date: -1, createdAt: -1 }).lean(),
      Account.find({ userId: user._id }).select('name').lean(),
      Category.find({ userId: user._id }).select('name').lean(),
    ]);

    const accMap = new Map(accounts.map((a) => [a._id.toString(), a.name]));
    const catMap = new Map(categories.map((c) => [c._id.toString(), c.name]));

    const header = [
      'Date',
      'Type',
      'Description',
      'Category',
      'Account',
      'To Account',
      'Original Amount',
      'Original Currency',
      'Base Amount',
      'Base Currency',
      'Exchange Rate',
      'Notes',
      'Tags',
    ].join(',');

    const rows = txs.map((tx) => {
      const s = serializeTransaction(tx);
      return [
        csvCell(s.date.slice(0, 10)),
        csvCell(s.type),
        csvCell(s.description),
        csvCell(s.categoryId ? catMap.get(s.categoryId) || '' : s.type === 'transfer' ? 'Transfer' : ''),
        csvCell(accMap.get(s.accountId) || ''),
        csvCell(s.toAccountId ? accMap.get(s.toAccountId) || '' : ''),
        csvCell(s.originalAmount),
        csvCell(s.originalCurrency),
        csvCell(s.convertedAmount),
        csvCell(s.baseCurrency),
        csvCell(s.exchangeRate),
        csvCell(s.notes),
        csvCell(s.tags.join('; ')),
      ].join(',');
    });

    const csv = [header, ...rows].join('\r\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="transactions-${new Date().toISOString().slice(0, 10)}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
