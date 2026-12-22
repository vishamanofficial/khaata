import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Budget } from '@/models/Budget';
import { Category } from '@/models/Category';
import { requireUser } from '@/lib/auth';
import { createBudgetSchema } from '@/lib/validators';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { roundMoney } from '@/lib/money';
import { getBudgetProgress } from '@/services/analytics';
import { serializeBudget } from '@/services/ledger';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const budgets = await getBudgetProgress(user);
    return NextResponse.json({ success: true, budgets });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const input = createBudgetSchema.parse(body);

    await connectDB();
    if (input.scope === 'category' && input.categoryId) {
      const cat = await Category.findOne({ _id: input.categoryId, userId: user._id });
      if (!cat) throw new NotFoundError('Selected category not found');
    }

    const currency = (input.currency || user.baseCurrency).toUpperCase();
    const budget = await Budget.create({
      userId: user._id,
      name: input.name,
      scope: input.scope,
      categoryId: input.scope === 'category' && input.categoryId ? input.categoryId : null,
      period: input.period,
      amount: mongoose.Types.Decimal128.fromString(roundMoney(input.amount, currency)),
      currency,
      startDate: input.startDate ? new Date(input.startDate) : null,
      endDate: input.endDate ? new Date(input.endDate) : null,
      isArchived: false,
    });

    return NextResponse.json({ success: true, budget: serializeBudget(budget) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
