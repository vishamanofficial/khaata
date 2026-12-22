import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { createLedgerTransaction } from '@/services/ledger';

const importSchema = z.object({
  accountId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  rows: z
    .array(
      z.object({
        date: z.string(),
        amount: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
        type: z.enum(['expense', 'income']).default('expense'),
        description: z.string().default(''),
      })
    )
    .max(500),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { accountId, rows } = importSchema.parse(await req.json());

    let imported = 0;
    let skipped = 0;

    for (const row of rows) {
      const num = Math.abs(Number(row.amount));
      if (!Number.isFinite(num) || num <= 0 || Number.isNaN(Date.parse(row.date))) {
        skipped += 1;
        continue;
      }
      try {
        await createLedgerTransaction(user, {
          type: row.type,
          accountId,
          amount: String(num),
          date: new Date(row.date).toISOString(),
          description: row.description.slice(0, 160),
          source: 'api',
        });
        imported += 1;
      } catch {
        skipped += 1;
      }
    }

    return NextResponse.json({ success: true, imported, skipped });
  } catch (err) {
    return handleApiError(err);
  }
}
