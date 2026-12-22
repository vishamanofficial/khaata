import mongoose, { Schema, Document } from 'mongoose';

export interface IGoal extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  targetAmount: mongoose.Types.Decimal128;
  currentAmount: mongoose.Types.Decimal128;
  currency: string;
  targetDate?: Date | null;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

const GoalSchema = new Schema<IGoal>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    targetAmount: { type: Schema.Types.Decimal128, required: true },
    currentAmount: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString('0.00'),
    },
    currency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    targetDate: { type: Date, default: null },
    color: { type: String, default: '#0071E3', maxlength: 20 },
  },
  { timestamps: true }
);

export const Goal =
  (mongoose.models.Goal as mongoose.Model<IGoal>) ||
  mongoose.model<IGoal>('Goal', GoalSchema);
