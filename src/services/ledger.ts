import mongoose, { ClientSession } from 'mongoose';
import { Account, IAccount } from '@/models/Account';
import { Category, ICategory } from '@/models/Category';
import { Transaction, ITransaction, TransactionSource, TransactionType } from '@/models/Transaction';
import { User, IUser } from '@/models/User';
import { IBudget } from '@/models/Budget';
import { runWithTransaction } from '@/lib/db';
import { NotFoundError, AppError } from '@/lib/errors';
import { addMoney, mulRate, negateMoney, roundMoney, subMoney } from '@/lib/money';
import { getExchangeRate } from './currency';

const d128 = (val: string) => mongoose.Types.Decimal128.fromString(val);

export function serializeAccount(a: IAccount | Record<string, unknown>) {
  const doc = a as unknown as IAccount;
  return {
    id: doc._id.toString(),
    name: doc.name,
    type: doc.type,
    currency: doc.currency,
    openingBalance: roundMoney(doc.openingBalance?.toString() || '0', doc.currency),
    currentBalance: roundMoney(doc.currentBalance?.toString() || '0', doc.currency),
    icon: doc.icon,
    color: doc.color,
    statementDay: doc.statementDay ?? null,
    dueDay: doc.dueDay ?? null,
    isArchived: doc.isArchived,
    createdAt: doc.createdAt?.toISOString?.() || new Date().toISOString(),
  };
}

export function serializeCategory(c: ICategory | Record<string, unknown>) {
  const doc = c as unknown as ICategory;
  return {
    id: doc._id.toString(),
    name: doc.name,
    type: doc.type,
    icon: doc.icon,
    color: doc.color,
    sortOrder: doc.sortOrder,
    isDefault: doc.isDefault,
    isArchived: doc.isArchived,
  };
}

export function serializeTransaction(t: ITransaction | Record<string, unknown>) {
  const doc = t as unknown as ITransaction;
  return {
    id: doc._id.toString(),
    type: doc.type,
    accountId: doc.accountId.toString(),
    toAccountId: doc.toAccountId ? doc.toAccountId.toString() : null,
    categoryId: doc.categoryId ? doc.categoryId.toString() : null,
    originalAmount: roundMoney(doc.originalAmount.toString(), doc.originalCurrency),
    originalCurrency: doc.originalCurrency,
    accountAmount: roundMoney(doc.accountAmount.toString(), doc.accountCurrency),
    accountCurrency: doc.accountCurrency,
    toAccountAmount:
      doc.toAccountAmount && doc.toAccountCurrency
        ? roundMoney(doc.toAccountAmount.toString(), doc.toAccountCurrency)
        : null,
    toAccountCurrency: doc.toAccountCurrency || null,
    baseCurrency: doc.baseCurrency,
    exchangeRate: doc.exchangeRate.toString(),
    convertedAmount: roundMoney(doc.convertedAmount.toString(), doc.baseCurrency),
    exchangeRateProvider: doc.exchangeRateProvider,
    exchangeRateTimestamp: doc.exchangeRateTimestamp?.toISOString?.() || new Date().toISOString(),
    isManualRate: Boolean(doc.isManualRate),
    date: doc.date instanceof Date ? doc.date.toISOString() : String(doc.date),
    description: doc.description || '',
    notes: doc.notes || '',
    tags: doc.tags || [],
    receiptUrl: doc.receiptUrl || '',
    idempotencyKey: doc.idempotencyKey || undefined,
    source: doc.source || 'web',
    createdAt: doc.createdAt?.toISOString?.() || new Date().toISOString(),
  };
}

export function serializeBudget(b: IBudget | Record<string, unknown>) {
  const doc = b as unknown as IBudget;
  return {
    id: doc._id.toString(),
    name: doc.name,
    scope: doc.scope,
    categoryId: doc.categoryId ? doc.categoryId.toString() : null,
    period: doc.period,
    amount: roundMoney(doc.amount.toString(), doc.currency),
    currency: doc.currency,
    startDate: doc.startDate ? doc.startDate.toISOString() : null,
    endDate: doc.endDate ? doc.endDate.toISOString() : null,
    isArchived: doc.isArchived,
  };
}

export interface CreateTxInput {
  type: TransactionType;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  amount: string;
  currency?: string;
  manualExchangeRate?: string | null;
  date: string;
  description?: string;
  notes?: string;
  tags?: string[];
  receiptUrl?: string;
  idempotencyKey?: string;
  source?: TransactionSource;
}

async function applyBalanceDelta(
  accountId: mongoose.Types.ObjectId,
  userId: mongoose.Types.ObjectId,
  delta: string,
  currency: string,
  session: ClientSession | null
): Promise<void> {
  const query = Account.findOne({ _id: accountId, userId });
  if (session) query.session(session);
  const acc = await query;
  if (!acc) {
    throw new NotFoundError('Account not found');
  }
  const next = addMoney(acc.currentBalance.toString(), delta, currency);
  acc.currentBalance = d128(next);
  await acc.save(session ? { session } : undefined);
}

async function reverseTransactionImpact(
  tx: ITransaction,
  userId: mongoose.Types.ObjectId,
  session: ClientSession | null
): Promise<void> {
  const amt = tx.accountAmount.toString();
  if (tx.type === 'expense') {
    await applyBalanceDelta(tx.accountId, userId, amt, tx.accountCurrency, session);
  } else if (tx.type === 'income') {
    await applyBalanceDelta(tx.accountId, userId, negateMoney(amt, tx.accountCurrency), tx.accountCurrency, session);
  } else if (tx.type === 'transfer') {
    await applyBalanceDelta(tx.accountId, userId, amt, tx.accountCurrency, session);
    if (tx.toAccountId && tx.toAccountAmount && tx.toAccountCurrency) {
      await applyBalanceDelta(
        tx.toAccountId,
        userId,
        negateMoney(tx.toAccountAmount.toString(), tx.toAccountCurrency),
        tx.toAccountCurrency,
        session
      );
    }
  }
}

async function computeConversionFields(
  user: IUser,
  input: {
    type: TransactionType;
    amount: string;
    currency?: string;
    manualExchangeRate?: string | null;
  },
  fromAccount: IAccount,
  toAccount: IAccount | null
) {
  const originalCurrency = (input.currency || fromAccount.currency).toUpperCase();
  const originalAmount = roundMoney(input.amount, originalCurrency);

  // Convert original -> user base currency (stored permanently for historical accuracy)
  const baseRateInfo = await getExchangeRate(
    originalCurrency,
    user.baseCurrency,
    input.manualExchangeRate
  );
  const convertedAmount = mulRate(originalAmount, baseRateInfo.rate, user.baseCurrency);

  // Convert original -> source account currency
  let accountAmount = originalAmount;
  if (originalCurrency !== fromAccount.currency) {
    const accRate = await getExchangeRate(originalCurrency, fromAccount.currency);
    accountAmount = mulRate(originalAmount, accRate.rate, fromAccount.currency);
  }

  // Convert source account -> destination account currency for transfers
  let toAccountAmount: string | null = null;
  let toAccountCurrency: string | null = null;
  if (input.type === 'transfer' && toAccount) {
    toAccountCurrency = toAccount.currency;
    if (originalCurrency === toAccount.currency) {
      toAccountAmount = originalAmount;
    } else if (fromAccount.currency === toAccount.currency) {
      toAccountAmount = accountAmount;
    } else {
      const destRate = await getExchangeRate(originalCurrency, toAccount.currency);
      toAccountAmount = mulRate(originalAmount, destRate.rate, toAccount.currency);
    }
  }

  return {
    originalAmount,
    originalCurrency,
    accountAmount,
    accountCurrency: fromAccount.currency,
    toAccountAmount,
    toAccountCurrency,
    baseCurrency: user.baseCurrency,
    exchangeRate: baseRateInfo.rate,
    convertedAmount,
    exchangeRateProvider: baseRateInfo.provider,
    exchangeRateTimestamp: baseRateInfo.timestamp,
    isManualRate: baseRateInfo.isManual,
  };
}

export async function createLedgerTransaction(
  user: IUser,
  input: CreateTxInput
): Promise<{ transaction: ITransaction; deduplicated: boolean }> {
  const uid = user._id;

  // Check idempotency key first to guarantee zero duplicate financial operations
  if (input.idempotencyKey) {
    const existing = await Transaction.findOne({ userId: uid, idempotencyKey: input.idempotencyKey });
    if (existing) {
      return { transaction: existing, deduplicated: true };
    }
  }

  const fromAccount = await Account.findOne({ _id: input.accountId, userId: uid });
  if (!fromAccount) throw new NotFoundError('Selected account not found.');

  let toAccount: IAccount | null = null;
  if (input.type === 'transfer') {
    if (!input.toAccountId) throw new AppError('Destination account is required for transfers.');
    if (input.toAccountId === input.accountId) {
      throw new AppError('Source and destination accounts must be different.');
    }
    toAccount = await Account.findOne({ _id: input.toAccountId, userId: uid });
    if (!toAccount) throw new NotFoundError('Destination account not found.');
  }

  if (input.categoryId && input.type !== 'transfer') {
    const cat = await Category.findOne({ _id: input.categoryId, userId: uid });
    if (!cat) throw new NotFoundError('Selected category not found.');
  }

  const conv = await computeConversionFields(user, input, fromAccount, toAccount);

  const created = await runWithTransaction(async (session) => {
    const txDoc = new Transaction({
      userId: uid,
      type: input.type,
      accountId: fromAccount._id,
      toAccountId: toAccount?._id || null,
      categoryId: input.type === 'transfer' ? null : input.categoryId || null,
      originalAmount: d128(conv.originalAmount),
      originalCurrency: conv.originalCurrency,
      accountAmount: d128(conv.accountAmount),
      accountCurrency: conv.accountCurrency,
      toAccountAmount: conv.toAccountAmount ? d128(conv.toAccountAmount) : null,
      toAccountCurrency: conv.toAccountCurrency,
      baseCurrency: conv.baseCurrency,
      exchangeRate: d128(conv.exchangeRate),
      convertedAmount: d128(conv.convertedAmount),
      exchangeRateProvider: conv.exchangeRateProvider,
      exchangeRateTimestamp: conv.exchangeRateTimestamp,
      isManualRate: conv.isManualRate,
      date: new Date(input.date),
      description: input.description || '',
      notes: input.notes || '',
      tags: input.tags || [],
      receiptUrl: input.receiptUrl || '',
      idempotencyKey: input.idempotencyKey || undefined,
      source: input.source || 'web',
    });

    await txDoc.save(session ? { session } : undefined);

    if (input.type === 'expense') {
      await applyBalanceDelta(
        fromAccount._id,
        uid,
        negateMoney(conv.accountAmount, conv.accountCurrency),
        conv.accountCurrency,
        session
      );
    } else if (input.type === 'income') {
      await applyBalanceDelta(fromAccount._id, uid, conv.accountAmount, conv.accountCurrency, session);
    } else if (input.type === 'transfer' && toAccount && conv.toAccountAmount && conv.toAccountCurrency) {
      await applyBalanceDelta(
        fromAccount._id,
        uid,
        negateMoney(conv.accountAmount, conv.accountCurrency),
        conv.accountCurrency,
        session
      );
      await applyBalanceDelta(
        toAccount._id,
        uid,
        conv.toAccountAmount,
        conv.toAccountCurrency,
        session
      );
    }

    // Remember recent account / category for ultra-fast Quick Add UX
    const userPatch: Record<string, unknown> = { lastAccountId: fromAccount._id };
    if (input.type === 'expense' && input.categoryId) {
      userPatch.lastExpenseCategoryId = new mongoose.Types.ObjectId(input.categoryId);
    }
    if (input.type === 'income' && input.categoryId) {
      userPatch.lastIncomeCategoryId = new mongoose.Types.ObjectId(input.categoryId);
    }
    await User.updateOne({ _id: uid }, { $set: userPatch }, session ? { session } : undefined);

    return txDoc;
  });

  return { transaction: created, deduplicated: false };
}

export async function updateLedgerTransaction(
  user: IUser,
  txId: string,
  patch: Partial<CreateTxInput>
): Promise<ITransaction> {
  const uid = user._id;
  const existing = await Transaction.findOne({ _id: txId, userId: uid });
  if (!existing) throw new NotFoundError('Transaction not found.');

  const nextType = patch.type || existing.type;
  const nextAccountId = patch.accountId || existing.accountId.toString();
  const nextToAccountId =
    nextType === 'transfer'
      ? patch.toAccountId !== undefined
        ? patch.toAccountId
        : existing.toAccountId?.toString() || null
      : null;

  if (nextType === 'transfer') {
    if (!nextToAccountId) throw new AppError('Destination account is required for transfers.');
    if (nextToAccountId === nextAccountId) {
      throw new AppError('Source and destination accounts must be different.');
    }
  }

  const fromAccount = await Account.findOne({ _id: nextAccountId, userId: uid });
  if (!fromAccount) throw new NotFoundError('Selected account not found.');

  const toAccount = nextToAccountId
    ? await Account.findOne({ _id: nextToAccountId, userId: uid })
    : null;
  if (nextType === 'transfer' && !toAccount) throw new NotFoundError('Destination account not found.');

  const nextCategoryId =
    nextType === 'transfer'
      ? null
      : patch.categoryId !== undefined
      ? patch.categoryId
      : existing.categoryId?.toString() || null;

  if (nextCategoryId) {
    const cat = await Category.findOne({ _id: nextCategoryId, userId: uid });
    if (!cat) throw new NotFoundError('Selected category not found.');
  }

  const nextAmount = patch.amount || existing.originalAmount.toString();
  const nextCurrency = (patch.currency || existing.originalCurrency).toUpperCase();

  const needsReconvert =
    patch.amount !== undefined ||
    patch.currency !== undefined ||
    patch.accountId !== undefined ||
    patch.toAccountId !== undefined ||
    patch.type !== undefined ||
    patch.manualExchangeRate !== undefined;

  const conv = needsReconvert
    ? await computeConversionFields(
        user,
        {
          type: nextType,
          amount: nextAmount,
          currency: nextCurrency,
          manualExchangeRate: patch.manualExchangeRate,
        },
        fromAccount,
        toAccount
      )
    : {
        originalAmount: roundMoney(existing.originalAmount.toString(), existing.originalCurrency),
        originalCurrency: existing.originalCurrency,
        accountAmount: roundMoney(existing.accountAmount.toString(), existing.accountCurrency),
        accountCurrency: existing.accountCurrency,
        toAccountAmount: existing.toAccountAmount && existing.toAccountCurrency
          ? roundMoney(existing.toAccountAmount.toString(), existing.toAccountCurrency)
          : null,
        toAccountCurrency: existing.toAccountCurrency || null,
        baseCurrency: existing.baseCurrency,
        exchangeRate: existing.exchangeRate.toString(),
        convertedAmount: roundMoney(existing.convertedAmount.toString(), existing.baseCurrency),
        exchangeRateProvider: existing.exchangeRateProvider,
        exchangeRateTimestamp: existing.exchangeRateTimestamp,
        isManualRate: existing.isManualRate,
      };

  return runWithTransaction(async (session) => {
    // 1. Reverse old financial impact
    await reverseTransactionImpact(existing, uid, session);

    // 2. Apply updated fields
    existing.type = nextType;
    existing.accountId = fromAccount._id;
    existing.toAccountId = toAccount?._id || null;
    existing.categoryId = nextCategoryId ? new mongoose.Types.ObjectId(nextCategoryId) : null;
    existing.originalAmount = d128(conv.originalAmount);
    existing.originalCurrency = conv.originalCurrency;
    existing.accountAmount = d128(conv.accountAmount);
    existing.accountCurrency = conv.accountCurrency;
    existing.toAccountAmount = conv.toAccountAmount ? d128(conv.toAccountAmount) : null;
    existing.toAccountCurrency = conv.toAccountCurrency;
    existing.baseCurrency = conv.baseCurrency;
    existing.exchangeRate = d128(conv.exchangeRate);
    existing.convertedAmount = d128(conv.convertedAmount);
    existing.exchangeRateProvider = conv.exchangeRateProvider;
    existing.exchangeRateTimestamp = conv.exchangeRateTimestamp;
    existing.isManualRate = conv.isManualRate;
    if (patch.date) existing.date = new Date(patch.date);
    if (patch.description !== undefined) existing.description = patch.description;
    if (patch.notes !== undefined) existing.notes = patch.notes;
    if (patch.tags !== undefined) existing.tags = patch.tags;

    await existing.save(session ? { session } : undefined);

    // 3. Apply new financial impact
    if (nextType === 'expense') {
      await applyBalanceDelta(
        fromAccount._id,
        uid,
        negateMoney(conv.accountAmount, conv.accountCurrency),
        conv.accountCurrency,
        session
      );
    } else if (nextType === 'income') {
      await applyBalanceDelta(fromAccount._id, uid, conv.accountAmount, conv.accountCurrency, session);
    } else if (nextType === 'transfer' && toAccount && conv.toAccountAmount && conv.toAccountCurrency) {
      await applyBalanceDelta(
        fromAccount._id,
        uid,
        negateMoney(conv.accountAmount, conv.accountCurrency),
        conv.accountCurrency,
        session
      );
      await applyBalanceDelta(
        toAccount._id,
        uid,
        conv.toAccountAmount,
        conv.toAccountCurrency,
        session
      );
    }

    return existing;
  });
}

export async function deleteLedgerTransaction(user: IUser, txId: string): Promise<void> {
  const uid = user._id;
  await runWithTransaction(async (session) => {
    const query = Transaction.findOne({ _id: txId, userId: uid });
    if (session) query.session(session);
    const existing = await query;
    if (!existing) throw new NotFoundError('Transaction not found.');

    await reverseTransactionImpact(existing, uid, session);
    await Transaction.deleteOne({ _id: existing._id, userId: uid }, session ? { session } : undefined);
  });
}

export async function recalculateAccountBalance(
  userId: mongoose.Types.ObjectId | string,
  accountId: string
): Promise<string> {
  const uid = new mongoose.Types.ObjectId(userId);
  const acc = await Account.findOne({ _id: accountId, userId: uid });
  if (!acc) throw new NotFoundError('Account not found.');

  let balance = roundMoney(acc.openingBalance.toString(), acc.currency);
  const txs = await Transaction.find({
    userId: uid,
    $or: [{ accountId: acc._id }, { toAccountId: acc._id }],
  }).lean();

  for (const tx of txs) {
    if (tx.type === 'income' && tx.accountId.toString() === acc._id.toString()) {
      balance = addMoney(balance, tx.accountAmount.toString(), acc.currency);
    } else if (tx.type === 'expense' && tx.accountId.toString() === acc._id.toString()) {
      balance = subMoney(balance, tx.accountAmount.toString(), acc.currency);
    } else if (tx.type === 'transfer') {
      if (tx.accountId.toString() === acc._id.toString()) {
        balance = subMoney(balance, tx.accountAmount.toString(), acc.currency);
      }
      if (tx.toAccountId?.toString() === acc._id.toString() && tx.toAccountAmount) {
        balance = addMoney(balance, tx.toAccountAmount.toString(), acc.currency);
      }
    }
  }

  acc.currentBalance = d128(balance);
  await acc.save();
  return balance;
}
