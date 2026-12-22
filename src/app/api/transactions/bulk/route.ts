import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Transaction } from '@/models/Transaction';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { deleteLedgerTransaction } from '@/services/ledger';

const bulkSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('delete'),
    ids: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).min(1).max(100),
  }),
  z.object({
    action: z.literal('categorize'),
    ids: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).min(1).max(100),
    categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/).nullable(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const input = bulkSchema.parse(await req.json());
    await connectDB();

    if (input.action === 'categorize') {
      const res = await Transaction.updateMany(
        { userId: user._id, _id: { $in: input.ids }, type: { $ne: 'transfer' } },
        { $set: { categoryId: input.categoryId } }
      );
      return NextResponse.json({ success: true, updated: res.modifiedCount });
    }

    let deleted = 0;
    for (const id of input.ids) {
      try {
        await deleteLedgerTransaction(user, id);
        deleted += 1;
      } catch {
        // skip missing ids
      }
    }
    return NextResponse.json({ success: true, deleted });
  } catch (err) {
    return handleApiError(err);
  }
}
