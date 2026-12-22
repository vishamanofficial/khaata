import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Recurring, RecurringFrequency } from '@/models/Recurring';
import { requireUser } from '@/lib/auth';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { createLedgerTransaction } from '@/services/ledger';

interface Ctx {
  params: Promise<{ id: string }>;
}

function advanceDate(date: Date, frequency: RecurringFrequency): Date {
  const next = new Date(date);
  if (frequency === 'daily') next.setDate(next.getDate() + 1);
  else if (frequency === 'weekly') next.setDate(next.getDate() + 7);
  else if (frequency === 'yearly') next.setFullYear(next.getFullYear() + 1);
  else next.setMonth(next.getMonth() + 1);
  return next;
}

export async function POST(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const action = body?.action === 'skip' ? 'skip' : 'confirm';

    await connectDB();
    const rec = await Recurring.findOne({ _id: id, userId: user._id });
    if (!rec) throw new NotFoundError('Recurring item not found');

    if (action === 'confirm') {
      await createLedgerTransaction(user, {
        type: rec.type,
        accountId: rec.accountId.toString(),
        categoryId: rec.categoryId?.toString() || null,
        amount: rec.amount.toString(),
        currency: rec.currency,
        date: new Date().toISOString(),
        description: rec.name,
        notes: rec.isSubscription ? 'Subscription' : 'Recurring entry',
        source: 'api',
      });
    }

    rec.nextDueDate = advanceDate(rec.nextDueDate, rec.frequency);
    await rec.save();

    return NextResponse.json({
      success: true,
      action,
      nextDueDate: rec.nextDueDate.toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    await connectDB();
    const rec = await Recurring.findOne({ _id: id, userId: user._id });
    if (!rec) throw new NotFoundError('Recurring item not found');
    if (typeof body.autoPost === 'boolean') rec.autoPost = body.autoPost;
    if (typeof body.isActive === 'boolean') rec.isActive = body.isActive;
    await rec.save();
    return NextResponse.json({ success: true, autoPost: Boolean(rec.autoPost) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await connectDB();
    const deleted = await Recurring.deleteOne({ _id: id, userId: user._id });
    if (deleted.deletedCount === 0) throw new NotFoundError('Recurring item not found');
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
