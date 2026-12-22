import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Category } from '@/models/Category';
import { requireUser } from '@/lib/auth';
import { updateCategorySchema } from '@/lib/validators';
import { handleApiError, NotFoundError } from '@/lib/errors';
import { serializeCategory } from '@/services/ledger';

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: Ctx) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    const body = await req.json();
    const input = updateCategorySchema.parse(body);

    await connectDB();
    const cat = await Category.findOne({ _id: id, userId: user._id });
    if (!cat) throw new NotFoundError('Category not found');

    if (input.name !== undefined) cat.name = input.name;
    if (input.icon !== undefined) cat.icon = input.icon;
    if (input.color !== undefined) cat.color = input.color;
    if (input.sortOrder !== undefined) cat.sortOrder = input.sortOrder;
    if (input.isArchived !== undefined) cat.isArchived = input.isArchived;

    await cat.save();
    return NextResponse.json({ success: true, category: serializeCategory(cat) });
  } catch (err) {
    return handleApiError(err);
  }
}
