import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Category } from '@/models/Category';
import { requireUser } from '@/lib/auth';
import { createCategorySchema } from '@/lib/validators';
import { handleApiError } from '@/lib/errors';
import { ensureDefaultCategories } from '@/services/workspace';
import { serializeCategory } from '@/services/ledger';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await connectDB();
    await ensureDefaultCategories(user._id);

    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';
    const type = req.nextUrl.searchParams.get('type');
    const filter: Record<string, unknown> = { userId: user._id };
    if (!includeArchived) filter.isArchived = false;
    if (type === 'expense' || type === 'income') filter.type = type;

    const categories = await Category.find(filter).sort({ type: 1, sortOrder: 1, name: 1 }).lean();
    return NextResponse.json({
      success: true,
      categories: categories.map((c) => serializeCategory(c)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const input = createCategorySchema.parse(body);

    await connectDB();
    const cat = await Category.create({
      userId: user._id,
      name: input.name,
      type: input.type,
      icon: input.icon,
      color: input.color,
      sortOrder: input.sortOrder,
      isDefault: false,
      isArchived: false,
    });

    return NextResponse.json({ success: true, category: serializeCategory(cat) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
