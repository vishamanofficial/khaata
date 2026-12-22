import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Goal } from '@/models/Goal';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { moneyPercentage, roundMoney, subMoney, toDecimal } from '@/lib/money';

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  targetAmount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  currentAmount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()).optional(),
  currency: z.string().trim().toUpperCase().optional(),
  targetDate: z.string().optional().nullable(),
  color: z.string().trim().max(20).default('#0071E3'),
});

function serializeGoal(g: any) {
  const target = roundMoney(g.targetAmount.toString(), g.currency);
  const current = roundMoney(g.currentAmount.toString(), g.currency);
  const remaining = toDecimal(target).gt(toDecimal(current)) ? subMoney(target, current, g.currency) : '0.00';
  let suggestedMonthly: string | null = null;
  if (g.targetDate && toDecimal(remaining).gt(0)) {
    const months = Math.max(
      1,
      Math.ceil((new Date(g.targetDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30))
    );
    suggestedMonthly = roundMoney(toDecimal(remaining).div(months).toString(), g.currency);
  }
  return {
    id: g._id.toString(),
    name: g.name,
    targetAmount: target,
    currentAmount: current,
    remaining,
    progress: Math.min(100, moneyPercentage(current, target)),
    suggestedMonthly,
    currency: g.currency,
    targetDate: g.targetDate ? new Date(g.targetDate).toISOString() : null,
    color: g.color || '#0071E3',
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();
    const goals = await Goal.find({ userId: user._id }).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, goals: goals.map(serializeGoal) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const input = createSchema.parse(await req.json());
    await connectDB();
    const cur = (input.currency || user.baseCurrency).toUpperCase();
    const doc = await Goal.create({
      userId: user._id,
      name: input.name,
      targetAmount: mongoose.Types.Decimal128.fromString(roundMoney(input.targetAmount, cur)),
      currentAmount: mongoose.Types.Decimal128.fromString(roundMoney(input.currentAmount || '0', cur)),
      currency: cur,
      targetDate: input.targetDate ? new Date(input.targetDate) : null,
      color: input.color,
    });
    return NextResponse.json({ success: true, goal: serializeGoal(doc) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
