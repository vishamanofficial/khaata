import mongoose, { Schema, Document } from 'mongoose';

export interface ITemplate extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  type: 'expense' | 'income';
  amount: mongoose.Types.Decimal128;
  currency: string;
  accountId: mongoose.Types.ObjectId;
  categoryId?: mongoose.Types.ObjectId | null;
  description: string;
  sortOrder: number;
  createdAt: Date;
}

const TemplateSchema = new Schema<ITemplate>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    type: { type: String, enum: ['expense', 'income'], default: 'expense' },
    amount: { type: Schema.Types.Decimal128, required: true },
    currency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    description: { type: String, default: '', trim: true, maxlength: 120 },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Template =
  (mongoose.models.Template as mongoose.Model<ITemplate>) ||
  mongoose.model<ITemplate>('Template', TemplateSchema);
