'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Download,
  Upload,
  Search,
  Pencil,
  Trash2,
  Copy,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Clock,
  Tag,
  X,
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
  const [categoryFilter, setCategoryFilter] = useState('');
  const [uncategorizedOnly, setUncategorizedOnly] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCatId, setBulkCatId] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [importAccountId, setImportAccountId] = useState('');
  const [importRows, setImportRows] = useState<Array<{ date: string; amount: string; type: 'expense' | 'income'; description: string }>>([]);
  const [importing, setImporting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TransactionDTO | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('uncategorized') === '1') setUncategorizedOnly(true);
    }
  }, []);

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
      if (uncategorizedOnly) qs.set('uncategorized', '1');
      else if (categoryFilter) qs.set('categoryId', categoryFilter);
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);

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
      if (!importAccountId && accRes.accounts?.[0]) {
        const firstActive = accRes.accounts.find((a) => !a.isArchived) || accRes.accounts[0];
        if (firstActive) setImportAccountId(firstActive.id);
      }
      setPending(pend);
    } catch {
      setPending(await listPendingTransactions());
    } finally {
      setLoading(false);
    }
  }, [user, page, search, type, accountId, categoryFilter, uncategorizedOnly, fromDate, toDate, importAccountId, pendingCount]);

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

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkCategorize = async () => {
    if (selectedIds.length === 0 || !bulkCatId) return;
    try {
      await apiFetch('/api/transactions/bulk', {
        method: 'POST',
        body: JSON.stringify({ action: 'categorize', ids: selectedIds, categoryId: bulkCatId }),
      });
      toast.success(`Categorized ${selectedIds.length} transaction(s).`);
      setSelectedIds([]);
      setBulkCatId('');
      loadData();
    } catch {
      toast.error('Bulk update failed.');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected transaction(s)? Balances will be reversed.`)) return;
    try {
      await apiFetch('/api/transactions/bulk', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete', ids: selectedIds }),
      });
      toast.success(`Deleted ${selectedIds.length} transaction(s).`);
      setSelectedIds([]);
      loadData();
    } catch {
      toast.error('Bulk delete failed.');
    }
  };

  const handleCsvFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      toast.error('CSV must include a header row and at least one entry.');
      return;
    }
    const splitCsvLine = (line: string) =>
      line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map((c) => c.replace(/^"|"$/g, '').trim());
    const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
    const dateIdx = headers.findIndex((h) => h.includes('date'));
    const amtIdx = headers.findIndex((h) => h.includes('amount') || h.includes('debit') || h.includes('value'));
    const descIdx = headers.findIndex((h) => h.includes('desc') || h.includes('narrat') || h.includes('merchant') || h.includes('note'));
    const typeIdx = headers.findIndex((h) => h.includes('type'));

    if (dateIdx < 0 || amtIdx < 0) {
      toast.error('Could not find Date and Amount columns in CSV.');
      return;
    }

    const parsed: typeof importRows = [];
    for (const line of lines.slice(1).slice(0, 200)) {
      const cols = splitCsvLine(line);
      const rawAmt = (cols[amtIdx] || '').replace(/[₹$,\s]/g, '');
      const num = parseFloat(rawAmt);
      if (!Number.isFinite(num) || num === 0) continue;
      const rawType = (typeIdx >= 0 ? cols[typeIdx] : '').toLowerCase();
      const txType: 'expense' | 'income' =
        rawType.includes('credit') || rawType.includes('income') || num > 0 && rawType === 'cr'
          ? 'income'
          : 'expense';
      parsed.push({
        date: cols[dateIdx] || new Date().toISOString().slice(0, 10),
        amount: String(Math.abs(num)),
        type: txType,
        description: descIdx >= 0 ? cols[descIdx] || '' : '',
      });
    }
    setImportRows(parsed);
    if (parsed.length === 0) toast.error('No valid rows found in CSV.');
  };

  const handleRunImport = async () => {
    if (!importAccountId || importRows.length === 0) return;
    setImporting(true);
    try {
      const res = await apiFetch<{ imported: number; skipped: number }>('/api/transactions/import', {
        method: 'POST',
        body: JSON.stringify({ accountId: importAccountId, rows: importRows }),
      });
      toast.success(`Imported ${res.imported} row(s)${res.skipped ? `, skipped ${res.skipped}` : ''}.`);
      setImportRows([]);
      setShowImport(false);
      loadData();
    } catch {
      toast.error('CSV import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <AppShell
      title="Activity"
      subtitle={`${pagination.total} transaction${pagination.total === 1 ? '' : 's'}`}
      action={
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowImport((v) => !v)}>
            <Upload className="w-3.5 h-3.5" />
            Import
          </Button>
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setUncategorizedOnly((v) => !v);
                setCategoryFilter('');
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-medium border transition cursor-pointer ${
                uncategorizedOnly
                  ? 'bg-[#0071E3] text-white border-[#0071E3]'
                  : 'bg-white text-[#1D1D1F] border-black/[0.08]'
              }`}
            >
              <Tag className="w-3 h-3" />
              Uncategorized
            </button>

            <select
              value={accountId}
              onChange={(e) => {
                setPage(1);
                setAccountId(e.target.value);
              }}
              className="rounded-full bg-white border border-black/[0.08] px-3 py-1.5 text-[12px] font-medium text-[#1D1D1F] focus:outline-none focus:border-[#0071E3] cursor-pointer"
            >
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setPage(1);
                setUncategorizedOnly(false);
                setCategoryFilter(e.target.value);
              }}
              className="rounded-full bg-white border border-black/[0.08] px-3 py-1.5 text-[12px] font-medium text-[#1D1D1F] focus:outline-none focus:border-[#0071E3] cursor-pointer"
            >
              <option value="">All categories</option>
              {categories.filter((c) => !c.isArchived).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setPage(1);
                setFromDate(e.target.value);
              }}
              title="From date"
              className="rounded-full bg-white border border-black/[0.08] px-3 py-1.5 text-[12px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setPage(1);
                setToDate(e.target.value);
              }}
              title="To date"
              className="rounded-full bg-white border border-black/[0.08] px-3 py-1.5 text-[12px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
            />
          </div>
        </div>
      </div>

      {/* CSV Import Wizard Panel */}
      {showImport && (
        <Card className="p-5 mb-6 animate-sheet-up border-[#0071E3]/20">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[#1D1D1F]">Import Bank / UPI CSV</h2>
              <p className="text-[12px] text-[#6E6E73]">
                Upload a CSV containing <code>Date</code>, <code>Amount</code>, and optional <code>Description</code> / <code>Type</code> columns.
              </p>
            </div>
            <button onClick={() => setShowImport(false)} className="p-1.5 rounded-full hover:bg-black/[0.05] cursor-pointer">
              <X className="w-4 h-4 text-[#6E6E73]" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={importAccountId}
              onChange={(e) => setImportAccountId(e.target.value)}
              className="rounded-[12px] bg-white border border-black/[0.08] px-3 py-2 text-[13px] text-[#1D1D1F]"
            >
              {accounts.filter((a) => !a.isArchived).map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => handleCsvFile(e.target.files?.[0] || null)}
              className="text-[12.5px] text-[#6E6E73] file:mr-3 file:rounded-full file:border-0 file:bg-[#0071E3]/10 file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-[#0071E3] cursor-pointer"
            />
            {importRows.length > 0 && (
              <Button variant="accent" size="sm" disabled={importing} onClick={handleRunImport}>
                {importing ? 'Importing…' : `Import ${importRows.length} rows`}
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="mb-4 px-4 py-2.5 rounded-[16px] bg-[#1D1D1F] text-white flex flex-wrap items-center justify-between gap-3 animate-sheet-up">
          <span className="text-[13px] font-semibold">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkCatId}
              onChange={(e) => setBulkCatId(e.target.value)}
              className="rounded-full bg-white/15 text-white px-3 py-1 text-[12px] focus:outline-none"
            >
              <option value="" className="text-[#1D1D1F]">Set category…</option>
              {categories.filter((c) => !c.isArchived).map((c) => (
                <option key={c.id} value={c.id} className="text-[#1D1D1F]">
                  {c.name}
                </option>
              ))}
            </select>
            {bulkCatId && (
              <Button size="sm" variant="accent" onClick={handleBulkCategorize}>
                Apply
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={handleBulkDelete}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </Button>
            <button
              onClick={() => setSelectedIds([])}
              className="text-[12px] text-white/70 hover:text-white px-1 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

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
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(tx.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelect(tx.id)}
                        aria-label={`Select ${tx.description || 'transaction'}`}
                        className="w-4 h-4 accent-[#0071E3] shrink-0 cursor-pointer"
                      />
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
