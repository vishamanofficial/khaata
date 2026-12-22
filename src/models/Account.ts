import mongoose, { Schema, Document } from 'mongoose';

export type AccountType = 'cash' | 'bank' | 'savings' | 'credit_card' | 'wallet' | 'other';

export interface IAccount extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  type: AccountType;
  currency: string;
  openingBalance: mongoose.Types.Decimal128;
  currentBalance: mongoose.Types.Decimal128;
  icon: string;
  color: string;
  statementDay?: number | null;
  dueDay?: number | null;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AccountSchema = new Schema<IAccount>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    type: {
      type: String,
      enum: ['cash', 'bank', 'savings', 'credit_card', 'wallet', 'other'],
      default: 'bank',
    },
    currency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    openingBalance: { type: Schema.Types.Decimal128, required: true, default: () => mongoose.Types.Decimal128.fromString('0.00') },
    currentBalance: { type: Schema.Types.Decimal128, required: true, default: () => mongoose.Types.Decimal128.fromString('0.00') },
    icon: { type: String, default: 'landmark', maxlength: 40 },
    color: { type: String, default: '#0F172A', maxlength: 20 },
    statementDay: { type: Number, min: 1, max: 31, default: null },
    dueDay: { type: Number, min: 1, max: 31, default: null },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

AccountSchema.index({ userId: 1, isArchived: 1, name: 1 });

export const Account =
  (mongoose.models.Account as mongoose.Model<IAccount>) ||
  mongoose.model<IAccount>('Account', AccountSchema);
