'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Repeat, Check, SkipForward, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, EmptyState, Input, Label, Select } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { formatCurrency } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { AccountDTO, CategoryDTO, RecurringDTO } from '@/lib/types';

export default function RecurringPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<RecurringDTO[]>([]);
  const [monthlySubs, setMonthlySubs] = useState('0.00');
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [nextDueDate, setNextDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isSubscription, setIsSubscription] = useState(true);
  const [autoPost, setAutoPost] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [recRes, accRes, catRes] = await Promise.all([
        apiFetch<{ items: RecurringDTO[]; monthlySubscriptions: string }>('/api/recurring'),
        apiFetch<{ accounts: AccountDTO[] }>('/api/accounts'),
        apiFetch<{ categories: CategoryDTO[] }>('/api/categories'),
      ]);
      setItems(recRes.items || []);
      setMonthlySubs(recRes.monthlySubscriptions || '0.00');
      setAccounts(accRes.accounts || []);
      setCategories(catRes.categories || []);
      if (!accountId && accRes.accounts?.[0]) setAccountId(accRes.accounts[0].id);
    } catch {
      // handled gracefully
    }
  }, [user, accountId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/recurring', {
        method: 'POST',
        body: JSON.stringify({
          name,
          type,
          amount,
          currency: user?.baseCurrency || 'INR',
          accountId,
          categoryId: categoryId || null,
          frequency,
          nextDueDate: new Date(`${nextDueDate}T12:00:00`).toISOString(),
          isSubscription,
          autoPost,
        }),
      });
      toast.success('Recurring entry added.');
      setName('');
      setAmount('');
      setShowForm(false);
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save');
    }
  };

  const handleAction = async (id: string, action: 'confirm' | 'skip') => {
    try {
      await apiFetch(`/api/recurring/${id}`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      toast.success(action === 'confirm' ? 'Logged to transactions & rescheduled.' : 'Skipped to next cycle.');
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const toggleAutoPost = async (item: RecurringDTO) => {
    try {
      await apiFetch(`/api/recurring/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ autoPost: !item.autoPost }),
      });
      toast.success(item.autoPost ? 'Auto-post disabled.' : 'Auto-post enabled.');
      loadData();
    } catch {
      toast.error('Could not update auto-post.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/recurring/${id}`, { method: 'DELETE' });
      toast.success('Recurring item removed.');
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const base = user?.baseCurrency || 'INR';

  return (
    <AppShell
      title="Recurring"
      subtitle="Subscriptions, rent, bills, and scheduled income"
      action={
        <Button variant="accent" size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus className="w-4 h-4" />
          New
        </Button>
      }
    >
      <Card className="p-5 sm:p-6 mb-5 flex items-center justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-[#6E6E73]">Monthly Subscriptions Total</div>
          <div className="text-[28px] font-bold tracking-[-0.03em] text-[#1D1D1F] tabular-nums mt-1">
            {formatCurrency(monthlySubs, base)}
          </div>
        </div>
        <div className="w-11 h-11 rounded-[14px] bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center shrink-0">
          <Repeat className="w-5 h-5" />
        </div>
      </Card>

      {showForm && (
        <Card className="p-6 mb-5 animate-sheet-up">
          <h2 className="text-[15px] font-semibold text-[#1D1D1F] mb-4">Schedule Entry</h2>
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <Label>Name</Label>
              <Input required placeholder="Netflix, Rent, SIP…" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={type} onChange={(e) => setType(e.target.value as 'expense' | 'income')}>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </Select>
            </div>
            <div>
              <Label>Amount ({base})</Label>
              <Input type="number" inputMode="decimal" step="any" min="0" required value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular-nums" />
            </div>
            <div>
              <Label>Frequency</Label>
              <Select value={frequency} onChange={(e) => setFrequency(e.target.value as 'daily' | 'weekly' | 'monthly' | 'yearly')}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
            <div>
              <Label>Account</Label>
              <Select value={accountId} required onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Category</Label>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Uncategorized</option>
                {categories.filter((c) => c.type === type).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Next Due Date</Label>
              <Input type="date" required value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center gap-4 pb-2">
              <label className="flex items-center gap-2 text-[13px] font-medium text-[#1D1D1F] cursor-pointer">
                <input type="checkbox" checked={isSubscription} onChange={(e) => setIsSubscription(e.target.checked)} className="w-4 h-4 accent-[#0071E3]" />
                Subscription
              </label>
              <label className="flex items-center gap-2 text-[13px] font-medium text-[#1D1D1F] cursor-pointer">
                <input type="checkbox" checked={autoPost} onChange={(e) => setAutoPost(e.target.checked)} className="w-4 h-4 accent-[#0071E3]" />
                Auto-post on due date
              </label>
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button type="submit" variant="accent" size="sm">Save Schedule</Button>
            </div>
          </form>
        </Card>
      )}

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Repeat className="w-5 h-5" />}
            title="No recurring bills yet"
            description="Track rent, Netflix, Spotify, gym, or salary so you never miss a cycle."
            action={<Button variant="accent" size="sm" onClick={() => setShowForm(true)}><Plus className="w-4 h-4" />Add First</Button>}
          />
        </Card>
      ) : (
        <Card className="divide-y divide-black/[0.06] overflow-hidden">
          {items.map((item) => (
            <div key={item.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-semibold text-[#1D1D1F]">{item.name}</span>
                  {item.isSubscription && <Badge tone="blue">Sub</Badge>}
                  <button
                    type="button"
                    onClick={() => toggleAutoPost(item)}
                    className="cursor-pointer"
                    title="Toggle auto-post on due date"
                  >
                    <Badge tone={item.autoPost ? 'emerald' : 'slate'}>
                      {item.autoPost ? 'Auto' : 'Manual'}
                    </Badge>
                  </button>
                </div>
                <div className="text-[12px] text-[#6E6E73] mt-0.5 capitalize">
                  {item.frequency} · {item.accountName} · Due {item.nextDueDate.slice(0, 10)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[14px] font-semibold tabular-nums mr-2 ${item.type === 'income' ? 'text-[#1F8A5B]' : 'text-[#1D1D1F]'}`}>
                  {item.type === 'income' ? '+' : '−'}{formatCurrency(item.amount, item.currency)}
                </span>
                <Button variant="secondary" size="sm" onClick={() => handleAction(item.id, 'confirm')} title="Confirm & log now">
                  <Check className="w-3.5 h-3.5" /> Log
                </Button>
                <button onClick={() => handleAction(item.id, 'skip')} title="Skip cycle" className="p-2 rounded-full text-[#8E8E93] hover:text-[#1D1D1F] hover:bg-black/[0.05] cursor-pointer">
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => handleDelete(item.id)} title="Delete" className="p-2 rounded-full text-[#8E8E93] hover:text-[#C8373B] hover:bg-[#FDF0F0] cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </AppShell>
  );
}
