import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { createTransactionSchema } from '@/lib/validators';
import { handleApiError } from '@/lib/errors';
import { createLedgerTransaction, serializeTransaction } from '@/services/ledger';

const syncBatchSchema = z.object({
  transactions: z.array(createTransactionSchema).max(50),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const { transactions } = syncBatchSchema.parse(body);

    const results: Array<{
      idempotencyKey?: string;
      status: 'synced' | 'duplicate' | 'failed';
      transactionId?: string;
      error?: string;
    }> = [];

    for (const item of transactions) {
      try {
        const { transaction, deduplicated } = await createLedgerTransaction(user, {
          ...item,
          source: 'offline_sync',
        });
        const s = serializeTransaction(transaction);
        results.push({
          idempotencyKey: item.idempotencyKey,
          status: deduplicated ? 'duplicate' : 'synced',
          transactionId: s.id,
        });
      } catch (err) {
        results.push({
          idempotencyKey: item.idempotencyKey,
          status: 'failed',
          error: err instanceof Error ? err.message : 'Failed to sync transaction',
        });
      }
    }

    return NextResponse.json({ success: true, results });
  } catch (err) {
    return handleApiError(err);
  }
}
