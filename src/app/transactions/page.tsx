'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Download,
  Search,
  Pencil,
  Trash2,
  Copy,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Clock,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { TransactionModal } from '@/components/TransactionModal';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SegmentedControl,
} from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { listPendingTransactions, PendingTransaction } from '@/lib/offline-db';
import { generateIdempotencyKey } from '@/lib/sync';
import { formatCurrency } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { AccountDTO, CategoryDTO, TransactionDTO } from '@/lib/types';

function formatDateHeading(iso: string): string {
  const today = new Date().toISOString().slice(0, 10);
  if (iso === today) return 'Today';
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function TransactionsPage() {
  const { user, pendingCount } = useAuth();
  const toast = useToast();

  const [txs, setTxs] = useState<TransactionDTO[]>([]);
  const [pending, setPending] = useState<PendingTransaction[]>([]);
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 30, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [type, setType] = useState<'all' | 'expense' | 'income' | 'transfer'>('all');
  const [accountId, setAccountId] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TransactionDTO | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '30',
        sortBy: 'date',
        sortDir: 'desc',
      });
      if (search.trim()) qs.set('search', search.trim());
      if (type !== 'all') qs.set('type', type);
      if (accountId) qs.set('accountId', accountId);

      const [txRes, accRes, catRes, pend] = await Promise.all([
        apiFetch<{ transactions: TransactionDTO[]; pagination: typeof pagination }>(
          `/api/transactions?${qs.toString()}`
        ),
        apiFetch<{ accounts: AccountDTO[] }>('/api/accounts?includeArchived=true'),
        apiFetch<{ categories: CategoryDTO[] }>('/api/categories?includeArchived=true'),
        listPendingTransactions(),
      ]);

      setTxs(txRes.transactions || []);
      setPagination(txRes.pagination);
      setAccounts(accRes.accounts || []);
      setCategories(catRes.categories || []);
      setPending(pend);
    } catch {
      setPending(await listPendingTransactions());
    } finally {
      setLoading(false);
    }
  }, [user, page, search, type, accountId, pendingCount]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const grouped = useMemo(() => {
    const map = new Map<string, TransactionDTO[]>();
    for (const tx of txs) {
      const day = tx.date.slice(0, 10);
      const list = map.get(day) || [];
      list.push(tx);
      map.set(day, list);
    }
    return Array.from(map.entries());
  }, [txs]);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this transaction and reverse its balance impact?')) return;
    try {
      await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
      toast.success('Transaction deleted.');
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const handleDuplicate = async (tx: TransactionDTO) => {
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type: tx.type,
          accountId: tx.accountId,
          toAccountId: tx.toAccountId,
          categoryId: tx.categoryId,
          amount: tx.originalAmount,
          currency: tx.originalCurrency,
          date: new Date().toISOString(),
          description: tx.description,
          notes: tx.notes,
          tags: tx.tags,
          idempotencyKey: generateIdempotencyKey(),
          source: 'web',
        }),
      });
      toast.success('Duplicated for today.');
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to duplicate');
    }
  };

  return (
    <AppShell
      title="Activity"
      subtitle={`${pagination.total} transaction${pagination.total === 1 ? '' : 's'}`}
      action={
        <div className="flex items-center gap-2">
          <a href="/api/transactions/export" download>
            <Button variant="secondary" size="sm">
              <Download className="w-3.5 h-3.5" />
              Export
            </Button>
          </a>
          <Button
            variant="accent"
            size="sm"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={2.4} />
            Add
          </Button>
        </div>
      }
    >
      {/* iOS-Style Search & Filter Bar */}
      <div className="space-y-3 mb-6">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            placeholder="Search merchants, notes, or tags"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="w-full rounded-[12px] bg-[#767680]/[0.09] pl-10 pr-4 py-2.5 text-[14px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:bg-white focus:ring-3 focus:ring-[#0071E3]/15 focus:outline-none transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <SegmentedControl
            value={type}
            onChange={(v) => {
              setPage(1);
              setType(v);
            }}
            options={[
              { value: 'all', label: 'All' },
              { value: 'expense', label: 'Expenses' },
              { value: 'income', label: 'Income' },
              { value: 'transfer', label: 'Transfers' },
            ]}
          />

          <select
            value={accountId}
            onChange={(e) => {
              setPage(1);
              setAccountId(e.target.value);
            }}
            className="rounded-full bg-white border border-black/[0.08] px-3.5 py-1.5 text-[12px] font-medium text-[#1D1D1F] focus:outline-none focus:border-[#0071E3] cursor-pointer"
          >
            <option value="">All accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Pending Offline Sync Section */}
      {pending.length > 0 && (
        <div className="mb-6">
          <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#B26A00] px-1 mb-2 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            Pending Sync ({pending.length})
          </div>
          <Card className="divide-y divide-black/[0.06] overflow-hidden border-[#B26A00]/20">
            {pending.map((p) => (
              <div key={p.idempotencyKey} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#1D1D1F] truncate">
                    {p.payload.description || p.displayCategoryName || p.payload.type}
                  </div>
                  <div className="text-[12px] text-[#6E6E73]">
                    {p.displayAccountName || 'Account'} · Stored on device
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[14px] font-semibold tabular-nums text-[#1D1D1F]">
                    {formatCurrency(p.payload.amount, p.payload.currency || user?.baseCurrency || 'INR')}
                  </div>
                  <Badge tone="amber">Queued</Badge>
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}

      {/* Date-Grouped Transactions */}
      {loading && txs.length === 0 ? (
        <div className="py-12 text-center text-[13px] text-[#6E6E73]">Loading activity…</div>
      ) : grouped.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ArrowLeftRight className="w-5 h-5" />}
            title="No matching transactions"
            description="Adjust your search or filters, or add a new entry."
            action={
              <Button
                variant="accent"
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                Add Entry
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {grouped.map(([day, items]) => (
            <section key={day}>
              <div className="text-[12px] font-semibold text-[#6E6E73] px-1 mb-2">
                {formatDateHeading(day)}
              </div>
              <Card className="divide-y divide-black/[0.06] overflow-hidden">
                {items.map((tx) => (
                  <div
                    key={tx.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setEditing(tx);
                      setModalOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setEditing(tx);
                        setModalOpen(true);
                      }
                    }}
                    className="group px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.02] active:bg-black/[0.04] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          tx.type === 'income'
                            ? 'bg-[#EBF7F1] text-[#1F8A5B]'
                            : tx.type === 'expense'
                            ? 'bg-[#FDF0F0] text-[#C8373B]'
                            : 'bg-[#F2F2F7] text-[#4B5563]'
                        }`}
                      >
                        {tx.type === 'income' ? (
                          <ArrowDownLeft className="w-[18px] h-[18px]" />
                        ) : tx.type === 'expense' ? (
                          <ArrowUpRight className="w-[18px] h-[18px]" />
                        ) : (
                          <ArrowLeftRight className="w-[18px] h-[18px]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold tracking-[-0.01em] text-[#1D1D1F] truncate">
                          {tx.description || tx.categoryName || 'Transaction'}
                        </div>
                        <div className="text-[12px] text-[#6E6E73] truncate">
                          {tx.categoryName} · {tx.accountName}
                          {tx.toAccountName ? ` → ${tx.toAccountName}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div
                          className={`text-[14px] font-semibold tabular-nums ${
                            tx.type === 'income'
                              ? 'text-[#1F8A5B]'
                              : tx.type === 'expense'
                              ? 'text-[#1D1D1F]'
                              : 'text-[#6E6E73]'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}
                          {formatCurrency(tx.originalAmount, tx.originalCurrency)}
                        </div>
                        {tx.originalCurrency !== tx.baseCurrency && (
                          <div className="text-[11px] text-[#AEAEB2] tabular-nums">
                            ≈ {formatCurrency(tx.convertedAmount, tx.baseCurrency)}
                          </div>
                        )}
                      </div>

                      <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity ml-1">
                        <button
                          title="Duplicate"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicate(tx);
                          }}
                          className="p-1.5 rounded-[8px] text-[#8E8E93] hover:text-[#1D1D1F] hover:bg-black/[0.05] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          title="Edit"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditing(tx);
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-[8px] text-[#8E8E93] hover:text-[#0071E3] hover:bg-[#0071E3]/10 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          title="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(tx.id);
                          }}
                          className="p-1.5 rounded-[8px] text-[#8E8E93] hover:text-[#C8373B] hover:bg-[#FDF0F0] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px] mt-6 px-1">
          <span className="text-[#6E6E73] tabular-nums">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <TransactionModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSaved={loadData}
        accounts={accounts.filter((a) => !a.isArchived)}
        categories={categories}
        initial={editing}
      />
    </AppShell>
  );
}
