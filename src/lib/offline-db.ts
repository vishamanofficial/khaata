import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type { AccountDTO, CategoryDTO } from './types';

export interface PendingTransaction {
  idempotencyKey: string;
  payload: {
    type: 'expense' | 'income' | 'transfer';
    accountId: string;
    toAccountId?: string | null;
    categoryId?: string | null;
    amount: string;
    currency?: string;
    manualExchangeRate?: string | null;
    date: string;
    description?: string;
    notes?: string;
    tags?: string[];
    source: 'offline_sync' | 'quick_add' | 'web';
  };
  displayAccountName?: string;
  displayCategoryName?: string;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

interface KhaataOfflineDB extends DBSchema {
  pendingTransactions: {
    key: string;
    value: PendingTransaction;
  };
  metaCache: {
    key: string;
    value: {
      key: string;
      accounts?: AccountDTO[];
      categories?: CategoryDTO[];
      updatedAt: string;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<KhaataOfflineDB>> | null = null;

function getDb() {
  if (typeof window === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB<KhaataOfflineDB>('khaata-offline-v1', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('pendingTransactions')) {
          db.createObjectStore('pendingTransactions', { keyPath: 'idempotencyKey' });
        }
        if (!db.objectStoreNames.contains('metaCache')) {
          db.createObjectStore('metaCache', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function enqueuePendingTransaction(item: PendingTransaction): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.put('pendingTransactions', item);
}

export async function listPendingTransactions(): Promise<PendingTransaction[]> {
  const db = await getDb();
  if (!db) return [];
  const all = await db.getAll('pendingTransactions');
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removePendingTransaction(key: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete('pendingTransactions', key);
}

export async function updatePendingTransactionError(key: string, error: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const item = await db.get('pendingTransactions', key);
  if (!item) return;
  item.attempts += 1;
  item.lastError = error;
  await db.put('pendingTransactions', item);
}

export async function cacheWorkspaceMeta(
  userId: string,
  accounts: AccountDTO[],
  categories: CategoryDTO[]
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.put('metaCache', {
    key: `meta:${userId}`,
    accounts,
    categories,
    updatedAt: new Date().toISOString(),
  });
}

export async function getCachedWorkspaceMeta(userId: string): Promise<{
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  updatedAt?: string;
}> {
  const db = await getDb();
  if (!db) return { accounts: [], categories: [] };
  const entry = await db.get('metaCache', `meta:${userId}`);
  return {
    accounts: entry?.accounts || [],
    categories: entry?.categories || [],
    updatedAt: entry?.updatedAt,
  };
}
