import mongoose from 'mongoose';
import { Category } from '@/models/Category';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '@/lib/defaults';
import { connectDB } from '@/lib/db';

export async function ensureDefaultCategories(userId: mongoose.Types.ObjectId | string): Promise<number> {
  await connectDB();
  const uid = new mongoose.Types.ObjectId(userId);
  const existingCount = await Category.countDocuments({ userId: uid });
  if (existingCount > 0) return existingCount;

  const docs = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].map((cat) => ({
    userId: uid,
    name: cat.name,
    type: cat.type,
    icon: cat.icon,
    color: cat.color,
    sortOrder: cat.sortOrder,
    isDefault: true,
    isArchived: false,
  }));

  await Category.insertMany(docs);
  return docs.length;
}
