import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Template } from '@/models/Template';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { roundMoney } from '@/lib/money';

const createSchema = z.object({
  name: z.string().trim().min(1).max(40),
  type: z.enum(['expense', 'income']).default('expense'),
  amount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  currency: z.string().trim().toUpperCase().optional(),
  accountId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional().nullable(),
  description: z.string().trim().max(120).default(''),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();
    const items = await Template.find({ userId: user._id }).sort({ sortOrder: 1, createdAt: 1 }).lean();
    return NextResponse.json({
      success: true,
      templates: items.map((t) => ({
        id: t._id.toString(),
        name: t.name,
        type: t.type,
        amount: roundMoney(t.amount.toString(), t.currency),
        currency: t.currency,
        accountId: t.accountId.toString(),
        categoryId: t.categoryId ? t.categoryId.toString() : null,
        description: t.description || '',
      })),
    });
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
    const doc = await Template.create({
      userId: user._id,
      name: input.name,
      type: input.type,
      amount: mongoose.Types.Decimal128.fromString(roundMoney(input.amount, cur)),
      currency: cur,
      accountId: input.accountId,
      categoryId: input.categoryId || null,
      description: input.description,
    });
    return NextResponse.json({
      success: true,
      template: {
        id: doc._id.toString(),
        name: doc.name,
        type: doc.type,
        amount: roundMoney(doc.amount.toString(), doc.currency),
        currency: doc.currency,
        accountId: doc.accountId.toString(),
        categoryId: doc.categoryId ? doc.categoryId.toString() : null,
        description: doc.description || '',
      },
    }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
