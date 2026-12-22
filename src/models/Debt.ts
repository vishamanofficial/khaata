import mongoose, { Schema, Document } from 'mongoose';

export interface IDebt extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  personName: string;
  direction: 'lent' | 'borrowed';
  amount: mongoose.Types.Decimal128;
  settledAmount: mongoose.Types.Decimal128;
  currency: string;
  accountId?: mongoose.Types.ObjectId | null;
  dueDate?: Date | null;
  notes: string;
  splitGroupId?: string | null;
  status: 'open' | 'settled';
  settledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const DebtSchema = new Schema<IDebt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    personName: { type: String, required: true, trim: true, maxlength: 80 },
    direction: { type: String, enum: ['lent', 'borrowed'], required: true },
    amount: { type: Schema.Types.Decimal128, required: true },
    settledAmount: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString('0.00'),
    },
    currency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', default: null },
    dueDate: { type: Date, default: null },
    notes: { type: String, default: '', trim: true, maxlength: 300 },
    splitGroupId: { type: String, default: null, maxlength: 64 },
    status: { type: String, enum: ['open', 'settled'], default: 'open', index: true },
    settledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

DebtSchema.index({ userId: 1, status: 1, dueDate: 1 });

export const Debt =
  (mongoose.models.Debt as mongoose.Model<IDebt>) ||
  mongoose.model<IDebt>('Debt', DebtSchema);
