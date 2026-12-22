import mongoose, { Schema, Document } from 'mongoose';

export type BudgetPeriod = 'weekly' | 'monthly' | 'custom';
export type BudgetScope = 'overall' | 'category';

export interface IBudget extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  scope: BudgetScope;
  categoryId?: mongoose.Types.ObjectId | null;
  period: BudgetPeriod;
  amount: mongoose.Types.Decimal128;
  currency: string;
  startDate?: Date | null;
  endDate?: Date | null;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BudgetSchema = new Schema<IBudget>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    scope: { type: String, enum: ['overall', 'category'], required: true, default: 'category' },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    period: { type: String, enum: ['weekly', 'monthly', 'custom'], required: true, default: 'monthly' },
    amount: { type: Schema.Types.Decimal128, required: true },
    currency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

BudgetSchema.index({ userId: 1, isArchived: 1, period: 1 });

export const Budget =
  (mongoose.models.Budget as mongoose.Model<IBudget>) ||
  mongoose.model<IBudget>('Budget', BudgetSchema);
