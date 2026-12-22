import mongoose, { Schema, Document } from 'mongoose';

export type TransactionType = 'expense' | 'income' | 'transfer';
export type TransactionSource = 'web' | 'quick_add' | 'offline_sync' | 'api';

export interface ITransaction extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  type: TransactionType;
  accountId: mongoose.Types.ObjectId;
  toAccountId?: mongoose.Types.ObjectId | null;
  categoryId?: mongoose.Types.ObjectId | null;

  // Multi-currency precision fields (Decimal128 - never JS float)
  originalAmount: mongoose.Types.Decimal128;
  originalCurrency: string;
  accountAmount: mongoose.Types.Decimal128;
  accountCurrency: string;
  toAccountAmount?: mongoose.Types.Decimal128 | null;
  toAccountCurrency?: string | null;
  baseCurrency: string;
  exchangeRate: mongoose.Types.Decimal128;
  convertedAmount: mongoose.Types.Decimal128;
  exchangeRateProvider: string;
  exchangeRateTimestamp: Date;
  isManualRate: boolean;

  date: Date;
  description: string;
  notes: string;
  tags: string[];
  receiptUrl?: string;
  idempotencyKey?: string;
  source: TransactionSource;
  createdAt: Date;
  updatedAt: Date;
}

const dec = (v = '0.00') => () => mongoose.Types.Decimal128.fromString(v);

const TransactionSchema = new Schema<ITransaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['expense', 'income', 'transfer'], required: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
    toAccountId: { type: Schema.Types.ObjectId, ref: 'Account', default: null },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },

    originalAmount: { type: Schema.Types.Decimal128, required: true },
    originalCurrency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    accountAmount: { type: Schema.Types.Decimal128, required: true, default: dec('0.00') },
    accountCurrency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    toAccountAmount: { type: Schema.Types.Decimal128, default: null },
    toAccountCurrency: { type: String, default: null, uppercase: true, trim: true, maxlength: 6 },
    baseCurrency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    exchangeRate: { type: Schema.Types.Decimal128, required: true, default: dec('1.00000000') },
    convertedAmount: { type: Schema.Types.Decimal128, required: true },
    exchangeRateProvider: { type: String, default: 'same-currency', maxlength: 60 },
    exchangeRateTimestamp: { type: Date, default: Date.now },
    isManualRate: { type: Boolean, default: false },

    date: { type: Date, required: true, index: true },
    description: { type: String, default: '', trim: true, maxlength: 200 },
    notes: { type: String, default: '', trim: true, maxlength: 1000 },
    tags: [{ type: String, trim: true, maxlength: 32 }],
    receiptUrl: { type: String, default: '', maxlength: 300000 },
    idempotencyKey: { type: String, trim: true, maxlength: 120 },
    source: {
      type: String,
      enum: ['web', 'quick_add', 'offline_sync', 'api'],
      default: 'web',
    },
  },
  { timestamps: true }
);

TransactionSchema.index({ userId: 1, date: -1, createdAt: -1 });
TransactionSchema.index({ userId: 1, type: 1, date: -1 });
TransactionSchema.index({ userId: 1, accountId: 1, date: -1 });
TransactionSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, sparse: true, partialFilterExpression: { idempotencyKey: { $type: 'string', $gt: '' } } }
);

export const Transaction =
  (mongoose.models.Transaction as mongoose.Model<ITransaction>) ||
  mongoose.model<ITransaction>('Transaction', TransactionSchema);
