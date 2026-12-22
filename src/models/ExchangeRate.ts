import mongoose, { Schema, Document } from 'mongoose';

export interface IExchangeRate extends Document {
  baseCurrency: string;
  targetCurrency: string;
  rate: mongoose.Types.Decimal128;
  provider: string;
  dateKey: string;
  fetchedAt: Date;
}

const ExchangeRateSchema = new Schema<IExchangeRate>(
  {
    baseCurrency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    targetCurrency: { type: String, required: true, uppercase: true, trim: true, maxlength: 6 },
    rate: { type: Schema.Types.Decimal128, required: true },
    provider: { type: String, required: true, maxlength: 60 },
    dateKey: { type: String, required: true, maxlength: 12 },
    fetchedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false }
);

ExchangeRateSchema.index({ baseCurrency: 1, targetCurrency: 1, dateKey: 1 }, { unique: true });

export const ExchangeRate =
  (mongoose.models.ExchangeRate as mongoose.Model<IExchangeRate>) ||
  mongoose.model<IExchangeRate>('ExchangeRate', ExchangeRateSchema);
