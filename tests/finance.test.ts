import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '@/lib/db';
import { User } from '@/models/User';
import { Account } from '@/models/Account';
import { Transaction } from '@/models/Transaction';
import { Budget } from '@/models/Budget';
import { hashPassword, verifyPassword, signAccessToken, verifyAccessToken } from '@/lib/auth';
import { addMoney, subMoney, mulRate } from '@/lib/money';
import { ensureDefaultCategories } from '@/services/workspace';
import {
  createLedgerTransaction,
  updateLedgerTransaction,
  deleteLedgerTransaction,
  recalculateAccountBalance,
} from '@/services/ledger';
import { getDashboardAnalytics } from '@/services/analytics';

process.env.USE_IN_MEMORY_DB = 'true';

describe('Money Decimal Engine', () => {
  it('avoids floating-point drift on additions and subtractions', () => {
    expect(addMoney('0.1', '0.2', 'USD')).toBe('0.30');
    expect(subMoney('100.00', '99.90', 'INR')).toBe('0.10');
    expect(mulRate('10.00', '84.50', 'INR')).toBe('845.00');
  });
});

describe('Auth Helpers', () => {
  it('hashes and verifies passwords with bcryptjs', async () => {
    const hash = await hashPassword('SecurePass123');
    expect(hash).not.toBe('SecurePass123');
    expect(await verifyPassword('SecurePass123', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('signs and verifies short-lived access tokens', () => {
    const fakeId = new mongoose.Types.ObjectId();
    const token = signAccessToken({ _id: fakeId, email: 'test@example.com' });
    const payload = verifyAccessToken(token);
    expect(payload?.sub).toBe(fakeId.toString());
    expect(payload?.email).toBe('test@example.com');
    expect(verifyAccessToken('invalid.token.here')).toBeNull();
  });
});

describe('Financial Ledger & Multi-User Isolation', () => {
  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    await disconnectDB();
  });

  it('handles expense, income, transfer, edit reversal, delete reversal, and idempotency accurately', async () => {
    const user = await User.create({
      name: 'User A',
      email: 'usera@example.com',
      passwordHash: await hashPassword('Password123'),
      baseCurrency: 'INR',
      timezone: 'Asia/Kolkata',
      dateFormat: 'DD/MM/YYYY',
      onboardingCompleted: true,
    });
    await ensureDefaultCategories(user._id);

    const bank = await Account.create({
      userId: user._id,
      name: 'HDFC Bank',
      type: 'bank',
      currency: 'INR',
      openingBalance: mongoose.Types.Decimal128.fromString('20000.00'),
      currentBalance: mongoose.Types.Decimal128.fromString('20000.00'),
    });

    const wallet = await Account.create({
      userId: user._id,
      name: 'Cash Wallet',
      type: 'cash',
      currency: 'INR',
      openingBalance: mongoose.Types.Decimal128.fromString('1000.00'),
      currentBalance: mongoose.Types.Decimal128.fromString('1000.00'),
    });

    const today = new Date().toISOString();

    // 1. Expense reduces balance
    const { transaction: expTx, deduplicated: d1 } = await createLedgerTransaction(user, {
      type: 'expense',
      accountId: bank._id.toString(),
      amount: '500.50',
      date: today,
      description: 'Groceries',
      idempotencyKey: 'idem-exp-1',
    });
    expect(d1).toBe(false);
    expect((await Account.findById(bank._id))?.currentBalance.toString()).toBe('19499.50');

    // 2. Duplicate idempotency key does NOT deduct twice
    const { deduplicated: d2 } = await createLedgerTransaction(user, {
      type: 'expense',
      accountId: bank._id.toString(),
      amount: '500.50',
      date: today,
      description: 'Groceries',
      idempotencyKey: 'idem-exp-1',
    });
    expect(d2).toBe(true);
    expect((await Account.findById(bank._id))?.currentBalance.toString()).toBe('19499.50');

    // 3. Income increases balance
    await createLedgerTransaction(user, {
      type: 'income',
      accountId: bank._id.toString(),
      amount: '5000.00',
      date: today,
      description: 'Freelance',
    });
    expect((await Account.findById(bank._id))?.currentBalance.toString()).toBe('24499.50');

    // 4. Transfer moves between accounts and does NOT count as income or expense
    await createLedgerTransaction(user, {
      type: 'transfer',
      accountId: bank._id.toString(),
      toAccountId: wallet._id.toString(),
      amount: '2000.00',
      date: today,
      description: 'ATM Withdrawal',
    });
    expect((await Account.findById(bank._id))?.currentBalance.toString()).toBe('22499.50');
    expect((await Account.findById(wallet._id))?.currentBalance.toString()).toBe('3000.00');

    const analytics = await getDashboardAnalytics(user, 'month');
    expect(analytics.summary.totalIncome).toBe('5000.00');
    expect(analytics.summary.totalExpenses).toBe('500.50');
    expect(analytics.summary.netSavings).toBe('4499.50');
    expect(analytics.summary.totalBalance).toBe('25499.50');

    // 5. Edit reverses old impact before applying new impact
    await updateLedgerTransaction(user, expTx._id.toString(), { amount: '1000.00' });
    expect((await Account.findById(bank._id))?.currentBalance.toString()).toBe('22000.00');

    // 6. Multi-currency expense with manual exchange rate override
    await createLedgerTransaction(user, {
      type: 'expense',
      accountId: bank._id.toString(),
      amount: '10.00',
      currency: 'USD',
      manualExchangeRate: '85.00',
      date: today,
      description: 'Cloud Hosting',
    });
    const usdTx = await Transaction.findOne({ userId: user._id, description: 'Cloud Hosting' }).lean();
    expect(usdTx?.originalCurrency).toBe('USD');
    expect(usdTx?.convertedAmount.toString()).toBe('850.00');
    expect(usdTx?.isManualRate).toBe(true);

    // 7. Delete reverses balance impact accurately
    await deleteLedgerTransaction(user, expTx._id.toString());
    const recalc = await recalculateAccountBalance(user._id, bank._id.toString());
    const freshBank = await Account.findById(bank._id);
    expect(freshBank?.currentBalance.toString()).toBe(recalc);
  });

  it('strictly isolates User A and User B financial records', async () => {
    const userA = await User.create({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: await hashPassword('Password123'),
      baseCurrency: 'INR',
      onboardingCompleted: true,
    });
    const userB = await User.create({
      name: 'Bob',
      email: 'bob@example.com',
      passwordHash: await hashPassword('Password123'),
      baseCurrency: 'USD',
      onboardingCompleted: true,
    });

    const accB = await Account.create({
      userId: userB._id,
      name: 'Bob Bank',
      type: 'bank',
      currency: 'USD',
      openingBalance: mongoose.Types.Decimal128.fromString('1000.00'),
      currentBalance: mongoose.Types.Decimal128.fromString('1000.00'),
    });

    await Budget.create({
      userId: userB._id,
      name: 'Bob Budget',
      scope: 'overall',
      period: 'monthly',
      amount: mongoose.Types.Decimal128.fromString('500.00'),
      currency: 'USD',
    });

    // User A cannot create a transaction against User B's account
    await expect(
      createLedgerTransaction(userA, {
        type: 'expense',
        accountId: accB._id.toString(),
        amount: '50.00',
        date: new Date().toISOString(),
      })
    ).rejects.toThrow();

    // User A sees zero accounts and zero budgets
    expect(await Account.countDocuments({ userId: userA._id })).toBe(0);
    expect(await Budget.countDocuments({ userId: userA._id })).toBe(0);
  });
});
