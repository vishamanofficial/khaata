import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Transaction } from '@/models/Transaction';
import { Account } from '@/models/Account';
import { Category } from '@/models/Category';
import { requireUser } from '@/lib/auth';
import { createTransactionSchema } from '@/lib/validators';
import { handleApiError } from '@/lib/errors';
import { createLedgerTransaction, serializeTransaction } from '@/services/ledger';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();

    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, Number(sp.get('page') || '1') || 1);
    const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || '25') || 25));
    const type = sp.get('type');
    const accountId = sp.get('accountId');
    const categoryId = sp.get('categoryId');
    const uncategorized = sp.get('uncategorized') === '1';
    const search = sp.get('search')?.trim();
    const from = sp.get('from');
    const to = sp.get('to');
    const sortBy = sp.get('sortBy') === 'amount' ? 'convertedAmount' : 'date';
    const sortDir = sp.get('sortDir') === 'asc' ? 1 : -1;

    const filter: Record<string, unknown> = { userId: user._id };
    if (type === 'expense' || type === 'income' || type === 'transfer') filter.type = type;
    if (accountId && /^[0-9a-fA-F]{24}$/.test(accountId)) {
      filter.$or = [{ accountId }, { toAccountId: accountId }];
    }
    if (uncategorized) {
      filter.categoryId = null;
      if (!filter.type) filter.type = { $ne: 'transfer' };
    } else if (categoryId && /^[0-9a-fA-F]{24}$/.test(categoryId)) {
      filter.categoryId = categoryId;
    }
    if (from || to) {
      const dateCond: Record<string, Date> = {};
      if (from && !Number.isNaN(Date.parse(from))) dateCond.$gte = new Date(from);
      if (to && !Number.isNaN(Date.parse(to))) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        dateCond.$lte = end;
      }
      if (Object.keys(dateCond).length > 0) filter.date = dateCond;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = { $regex: escaped, $options: 'i' };
      const searchCond = [{ description: regex }, { notes: regex }, { tags: regex }];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    const [total, txs, accounts, categories] = await Promise.all([
      Transaction.countDocuments(filter),
      Transaction.find(filter)
        .sort({ [sortBy]: sortDir, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Account.find({ userId: user._id }).select('name currency color').lean(),
      Category.find({ userId: user._id }).select('name icon color type').lean(),
    ]);

    const accMap = new Map(accounts.map((a) => [a._id.toString(), a]));
    const catMap = new Map(categories.map((c) => [c._id.toString(), c]));

    const items = txs.map((tx) => {
      const s = serializeTransaction(tx);
      return {
        ...s,
        accountName: accMap.get(s.accountId)?.name || 'Account',
        toAccountName: s.toAccountId ? accMap.get(s.toAccountId)?.name || 'Account' : null,
        categoryName: s.categoryId
          ? catMap.get(s.categoryId)?.name || 'Other'
          : s.type === 'transfer'
          ? 'Transfer'
          : 'Uncategorized',
        categoryColor: s.categoryId ? catMap.get(s.categoryId)?.color || '#64748B' : '#3B82F6',
      };
    });

    return NextResponse.json({
      success: true,
      transactions: items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const headerKey = req.headers.get('idempotency-key')?.trim();
    const input = createTransactionSchema.parse({
      ...body,
      idempotencyKey: body?.idempotencyKey || headerKey || undefined,
    });

    const { transaction, deduplicated } = await createLedgerTransaction(user, input);
    return NextResponse.json(
      {
        success: true,
        deduplicated,
        transaction: serializeTransaction(transaction),
      },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
