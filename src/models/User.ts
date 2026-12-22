import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  baseCurrency: string;
  timezone: string;
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  emailVerified: boolean;
  onboardingCompleted: boolean;
  lastAccountId?: mongoose.Types.ObjectId;
  lastExpenseCategoryId?: mongoose.Types.ObjectId;
  lastIncomeCategoryId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 180 },
    passwordHash: { type: String, required: true, select: false },
    baseCurrency: { type: String, default: 'INR', uppercase: true, trim: true, maxlength: 6 },
    timezone: { type: String, default: 'Asia/Kolkata', trim: true },
    dateFormat: {
      type: String,
      enum: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'],
      default: 'DD/MM/YYYY',
    },
    emailVerified: { type: Boolean, default: false },
    onboardingCompleted: { type: Boolean, default: false },
    lastAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    lastExpenseCategoryId: { type: Schema.Types.ObjectId, ref: 'Category' },
    lastIncomeCategoryId: { type: Schema.Types.ObjectId, ref: 'Category' },
  },
  { timestamps: true }
);

export const User =
  (mongoose.models.User as mongoose.Model<IUser>) || mongoose.model<IUser>('User', UserSchema);
