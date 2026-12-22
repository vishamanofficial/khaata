import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Budget } from '@/models/Budget';
import { requireUser } from '@/lib/auth';
import { updateBudgetSchema } from '@/lib/validators';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { roundMoney } from '@/lib/money';
import { serializeBudget } from '@/services/ledger';

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json();
    const input = updateBudgetSchema.parse(body);

    await connectDB();
    const budget = await Budget.findOne({ _id: id, userId: user._id });
    if (!budget) throw new NotFoundError('Budget not found');

    if (input.name !== undefined) budget.name = input.name;
    if (input.amount !== undefined) {
      budget.amount = mongoose.Types.Decimal128.fromString(roundMoney(input.amount, budget.currency));
    }
    if (input.period !== undefined) budget.period = input.period;
    if (input.startDate !== undefined) budget.startDate = input.startDate ? new Date(input.startDate) : null;
    if (input.endDate !== undefined) budget.endDate = input.endDate ? new Date(input.endDate) : null;
    if (input.isArchived !== undefined) budget.isArchived = input.isArchived;

    await budget.save();
    return NextResponse.json({ success: true, budget: serializeBudget(budget) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await connectDB();

    const deleted = await Budget.deleteOne({ _id: id, userId: user._id });
    if (deleted.deletedCount === 0) throw new NotFoundError('Budget not found');

    return NextResponse.json({ success: true, message: 'Budget deleted.' });
  } catch (err) {
    return handleApiError(err);
  }
}
