import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Template } from '@/models/Template';
import { requireUser } from '@/lib/auth';
import { handleApiError, NotFoundError } from '@/lib/errors';

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const { id } = await context.params;
    await connectDB();
    const res = await Template.deleteOne({ _id: id, userId: user._id });
    if (res.deletedCount === 0) throw new NotFoundError('Template not found');
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
