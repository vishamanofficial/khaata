'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Users, CheckCircle2, Trash2, SplitSquareHorizontal, MessageCircle } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, EmptyState, Input, Label, Select } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { formatCurrency } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { AccountDTO, DebtDTO } from '@/lib/types';

export default function DebtsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [debts, setDebts] = useState<DebtDTO[]>([]);
  const [netByPerson, setNetByPerson] = useState<Array<{ personName: string; net: string }>>([]);
  const [summary, setSummary] = useState({ totalLent: '0.00', totalBorrowed: '0.00' });
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [showSplit, setShowSplit] = useState(false);

  const [personName, setPersonName] = useState('');
  const [direction, setDirection] = useState<'lent' | 'borrowed'>('lent');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  // Split-bill state
  const [splitDesc, setSplitDesc] = useState('');
  const [splitTotal, setSplitTotal] = useState('');
  const [splitFriends, setSplitFriends] = useState('');
  const [partialTarget, setPartialTarget] = useState<DebtDTO | null>(null);
  const [partialAmount, setPartialAmount] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [dRes, aRes] = await Promise.all([
        apiFetch<{
          debts: DebtDTO[];
          netByPerson?: Array<{ personName: string; net: string }>;
          summary: typeof summary;
        }>('/api/debts'),
        apiFetch<{ accounts: AccountDTO[] }>('/api/accounts'),
      ]);
      setDebts(dRes.debts || []);
      setNetByPerson(dRes.netByPerson || []);
      if (dRes.summary) setSummary(dRes.summary);
      setAccounts(aRes.accounts || []);
      if (!accountId && aRes.accounts?.[0]) setAccountId(aRes.accounts[0].id);
    } catch {
      // ignore
    }
  }, [user, accountId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const base = user?.baseCurrency || 'INR';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/debts', {
        method: 'POST',
        body: JSON.stringify({
          personName,
          direction,
          amount,
          currency: base,
          accountId: accountId || null,
          dueDate: dueDate ? new Date(`${dueDate}T12:00:00`).toISOString() : null,
          notes,
        }),
      });
      toast.success('Added to split tracker.');
      setPersonName('');
      setAmount('');
      setNotes('');
      setShowForm(false);
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save');
    }
  };

  const handleSplitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const friends = splitFriends
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (friends.length === 0 || !accountId) {
      toast.error('Add at least one friend name and select the account you paid from.');
      return;
    }
    try {
      const res = await apiFetch<{ perPerson: string; friendsCount: number }>('/api/debts', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'split_bill',
          description: splitDesc,
          totalAmount: splitTotal,
          friends,
          accountId,
          currency: base,
        }),
      });
      toast.success(`Logged your ${formatCurrency(res.perPerson, base)} share & split with ${res.friendsCount} friend(s).`);
      setSplitDesc('');
      setSplitTotal('');
      setSplitFriends('');
      setShowSplit(false);
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to split bill');
    }
  };

  const handleSettle = async (d: DebtDTO, customAmount?: string) => {
    try {
      await apiFetch(`/api/debts/${d.id}`, {
        method: 'POST',
        body: JSON.stringify({
          accountId: d.accountId || accountId || undefined,
          settleAmount: customAmount || undefined,
        }),
      });
      toast.success(customAmount ? `Recorded ${formatCurrency(customAmount, d.currency)} payment from ${d.personName}.` : `Marked settled with ${d.personName}.`);
      setPartialTarget(null);
      setPartialAmount('');
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to settle');
    }
  };

  const openWhatsAppNudge = (d: DebtDTO) => {
    const due = d.remainingAmount || d.amount;
    const msg = encodeURIComponent(
      `Hey ${d.personName}! Friendly reminder for ${formatCurrency(due, d.currency)}${d.notes ? ` (${d.notes})` : ''}. Thanks!`
    );
    window.open(`https://wa.me/?text=${msg}`, '_blank', 'noopener,noreferrer');
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/debts/${id}`, { method: 'DELETE' });
    loadData();
  };

  return (
    <AppShell
      title="Splits & Debts"
      subtitle="Track money lent to friends or borrowed"
      action={
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => { setShowSplit((v) => !v); setShowForm(false); }}>
            <SplitSquareHorizontal className="w-4 h-4" />
            Split Bill
          </Button>
          <Button variant="accent" size="sm" onClick={() => { setShowForm((v) => !v); setShowSplit(false); }}>
            <Plus className="w-4 h-4" />
            New
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-4 mb-5">
        <Card className="p-5">
          <div className="text-[12px] font-medium text-[#6E6E73]">Owed to Me</div>
          <div className="text-[24px] font-bold text-[#1F8A5B] tabular-nums mt-1">
            {formatCurrency(summary.totalLent, base)}
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] font-medium text-[#6E6E73]">I Owe</div>
          <div className="text-[24px] font-bold text-[#C8373B] tabular-nums mt-1">
            {formatCurrency(summary.totalBorrowed, base)}
          </div>
        </Card>
      </div>

      {netByPerson.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 no-scrollbar">
          {netByPerson.map((p) => {
            const isPositive = Number(p.net) > 0;
            return (
              <div
                key={p.personName}
                className="px-3.5 py-2 rounded-full bg-white border border-black/[0.06] text-[12px] flex items-center gap-2 shrink-0"
              >
                <span className="font-semibold text-[#1D1D1F]">{p.personName}</span>
                <span className={`font-bold tabular-nums ${isPositive ? 'text-[#1F8A5B]' : 'text-[#C8373B]'}`}>
                  {isPositive ? `+${formatCurrency(p.net, base)}` : `−${formatCurrency(String(Math.abs(Number(p.net))), base)}`}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {showSplit && (
        <Card className="p-6 mb-5 animate-sheet-up border-[#0071E3]/20">
          <h2 className="text-[15px] font-semibold text-[#1D1D1F] mb-1">Split a Bill Equally</h2>
          <p className="text-[12px] text-[#6E6E73] mb-4">
            Logs <strong>only your share</strong> as your expense and tracks what each friend owes you.
          </p>
          <form onSubmit={handleSplitBill} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <Label>Bill Description</Label>
              <Input required placeholder="Dinner at Goa…" value={splitDesc} onChange={(e) => setSplitDesc(e.target.value)} />
            </div>
            <div>
              <Label>Total Bill ({base})</Label>
              <Input type="number" inputMode="decimal" step="any" min="0" required value={splitTotal} onChange={(e) => setSplitTotal(e.target.value)} className="tabular-nums" />
            </div>
            <div>
              <Label>Friends (comma-separated)</Label>
              <Input required placeholder="Rahul, Priya, Aman" value={splitFriends} onChange={(e) => setSplitFriends(e.target.value)} />
            </div>
            <div>
              <Label>Paid From Account</Label>
              <Select value={accountId} required onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowSplit(false)}>Cancel</Button>
              <Button type="submit" variant="accent" size="sm">Split & Log My Share</Button>
            </div>
          </form>
        </Card>
      )}

      {partialTarget && (
        <Card className="p-5 mb-5 animate-sheet-up border-[#1F8A5B]/25">
          <div className="text-[14px] font-semibold text-[#1D1D1F] mb-2">
            Record Payment — {partialTarget.personName} (remaining {formatCurrency(partialTarget.remainingAmount || partialTarget.amount, partialTarget.currency)})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder="Amount paid"
              value={partialAmount}
              onChange={(e) => setPartialAmount(e.target.value)}
              className="w-40 tabular-nums"
            />
            <Button size="sm" variant="accent" onClick={() => handleSettle(partialTarget, partialAmount)}>
              Save Payment
            </Button>
            <Button size="sm" variant="secondary" onClick={() => handleSettle(partialTarget)}>
              Mark Fully Settled
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPartialTarget(null)}>
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {showForm && (
        <Card className="p-6 mb-5 animate-sheet-up">
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <Label>Person</Label>
              <Input required placeholder="Friend's name" value={personName} onChange={(e) => setPersonName(e.target.value)} />
            </div>
            <div>
              <Label>Direction</Label>
              <Select value={direction} onChange={(e) => setDirection(e.target.value as 'lent' | 'borrowed')}>
                <option value="lent">They owe me (Lent)</option>
                <option value="borrowed">I owe them (Borrowed)</option>
              </Select>
            </div>
            <div>
              <Label>Amount ({base})</Label>
              <Input type="number" inputMode="decimal" step="any" min="0" required value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular-nums" />
            </div>
            <div>
              <Label>Settle Account</Label>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">None</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Due Date (optional)</Label>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div>
              <Label>Note</Label>
              <Input placeholder="Dinner split, trip…" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button type="submit" variant="accent" size="sm">Save</Button>
            </div>
          </form>
        </Card>
      )}

      {debts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title="All settled up"
            description="Track dinner splits or money lent so your personal spending stays accurate."
          />
        </Card>
      ) : (
        <Card className="divide-y divide-black/[0.06] overflow-hidden">
          {debts.map((d) => (
            <div key={d.id} className={`px-5 py-4 flex flex-wrap items-center justify-between gap-3 ${d.status === 'settled' ? 'opacity-55' : ''}`}>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-semibold text-[#1D1D1F]">{d.personName}</span>
                  <Badge tone={d.status === 'settled' ? 'slate' : d.direction === 'lent' ? 'emerald' : 'rose'}>
                    {d.status === 'settled' ? 'Settled' : d.direction === 'lent' ? 'Owes you' : 'You owe'}
                  </Badge>
                </div>
                <div className="text-[12px] text-[#6E6E73] mt-0.5">
                  {d.notes || 'Split entry'}
                  {d.dueDate ? ` · Due ${d.dueDate.slice(0, 10)}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-right mr-1">
                  <div className="text-[14px] font-bold tabular-nums text-[#1D1D1F]">
                    {formatCurrency(d.remainingAmount ?? d.amount, d.currency)}
                  </div>
                  {d.settledAmount && Number(d.settledAmount) > 0 && d.status === 'open' && (
                    <div className="text-[10.5px] text-[#6E6E73] tabular-nums">
                      of {formatCurrency(d.amount, d.currency)}
                    </div>
                  )}
                </div>
                {d.status === 'open' && d.direction === 'lent' && (
                  <button
                    onClick={() => openWhatsAppNudge(d)}
                    title="Send WhatsApp reminder"
                    className="p-2 rounded-full text-[#1F8A5B] hover:bg-[#EBF7F1] cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </button>
                )}
                {d.status === 'open' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setPartialTarget(d);
                      setPartialAmount(d.remainingAmount || d.amount);
                    }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Settle
                  </Button>
                )}
                <button onClick={() => handleDelete(d.id)} className="p-2 rounded-full text-[#8E8E93] hover:text-[#C8373B] hover:bg-[#FDF0F0] cursor-pointer">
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
