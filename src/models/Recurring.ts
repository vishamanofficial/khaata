import mongoose, { Schema, Document } from 'mongoose';

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface IRecurring extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  type: 'expense' | 'income';
  amount: mongoose.Types.Decimal128;
  currency: string;
  accountId: mongoose.Types.ObjectId;
  categoryId?: mongoose.Types.ObjectId | null;
  frequency: RecurringFrequency;
  nextDueDate: Date;
  isSubscription: boolean;
  isActive: boolean;
  autoPost: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RecurringSchema = new Schema<IRecurring>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    type: { type: String, enum: ['expense', 'income'], required: true, default: 'expense' },
    amount: { type: Schema.Types.Decimal128, required: true },
    currency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    frequency: { type: String, enum: ['daily', 'weekly', 'monthly', 'yearly'], default: 'monthly' },
    nextDueDate: { type: Date, required: true, index: true },
    isSubscription: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    autoPost: { type: Boolean, default: false },
  },
  { timestamps: true }
);

RecurringSchema.index({ userId: 1, isActive: 1, nextDueDate: 1 });

export const Recurring =
  (mongoose.models.Recurring as mongoose.Model<IRecurring>) ||
  mongoose.model<IRecurring>('Recurring', RecurringSchema);
