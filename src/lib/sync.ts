import { apiFetch } from './client-api';
import {
  listPendingTransactions,
  removePendingTransaction,
  updatePendingTransactionError,
} from './offline-db';

export async function syncPendingTransactions(): Promise<{
  synced: number;
  failed: number;
  remaining: number;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const q = await listPendingTransactions();
    return { synced: 0, failed: 0, remaining: q.length };
  }

  const queue = await listPendingTransactions();
  if (queue.length === 0) {
    return { synced: 0, failed: 0, remaining: 0 };
  }

  try {
    const res = await apiFetch<{
      success: boolean;
      results: Array<{
        idempotencyKey?: string;
        status: 'synced' | 'duplicate' | 'failed';
        error?: string;
      }>;
    }>('/api/sync', {
      method: 'POST',
      body: JSON.stringify({
        transactions: queue.map((q) => ({
          ...q.payload,
          idempotencyKey: q.idempotencyKey,
        })),
      }),
    });

    let synced = 0;
    let failed = 0;
    for (const r of res.results || []) {
      if (!r.idempotencyKey) continue;
      if (r.status === 'synced' || r.status === 'duplicate') {
        await removePendingTransaction(r.idempotencyKey);
        synced += 1;
      } else {
        await updatePendingTransactionError(r.idempotencyKey, r.error || 'Sync failed');
        failed += 1;
      }
    }

    const after = await listPendingTransactions();
    return { synced, failed, remaining: after.length };
  } catch (err) {
    return {
      synced: 0,
      failed: queue.length,
      remaining: queue.length,
    };
  }
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
