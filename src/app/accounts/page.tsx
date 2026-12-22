'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Wallet, Archive, RotateCcw, Pencil, Trash2, Scale } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, EmptyState, Input, Label, Select } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { ACCOUNT_TYPES } from '@/lib/defaults';
import { SUPPORTED_CURRENCIES, formatCurrency, subMoney, toDecimal } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { AccountDTO } from '@/lib/types';

// Restrained, mature matte palette for Apple Wallet-style cards
const COLORS = ['#1D1D1F', '#334155', '#1F5E5B', '#1F4E79', '#5B4B8A', '#7C4D3F'];

export default function AccountsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<AccountDTO | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number]['value']>('bank');
  const [currency, setCurrency] = useState('INR');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [color, setColor] = useState(COLORS[0]);
  const [statementDay, setStatementDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [reconciling, setReconciling] = useState<AccountDTO | null>(null);
  const [actualBalance, setActualBalance] = useState('');

  const loadAccounts = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ accounts: AccountDTO[] }>('/api/accounts?includeArchived=true');
      setAccounts(res.accounts || []);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType('bank');
    setCurrency(user?.baseCurrency || 'INR');
    setOpeningBalance('0');
    setColor(COLORS[0]);
    setStatementDay('');
    setDueDay('');
    setShowForm(true);
  };

  const openEdit = (acc: AccountDTO) => {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setCurrency(acc.currency);
    setOpeningBalance(acc.openingBalance);
    setColor(acc.color);
    setStatementDay(acc.statementDay ? String(acc.statementDay) : '');
    setDueDay(acc.dueDay ? String(acc.dueDay) : '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cardDates =
        type === 'credit_card'
          ? {
              statementDay: statementDay ? Number(statementDay) : null,
              dueDay: dueDay ? Number(dueDay) : null,
            }
          : { statementDay: null, dueDay: null };

      if (editing) {
        await apiFetch(`/api/accounts/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name, type, color, ...cardDates }),
        });
        toast.success('Account updated.');
      } else {
        await apiFetch('/api/accounts', {
          method: 'POST',
          body: JSON.stringify({ name, type, currency, openingBalance, color, ...cardDates }),
        });
        toast.success('Account created.');
      }
      setShowForm(false);
      loadAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save account');
    }
  };

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconciling) return;
    const diffStr = subMoney(actualBalance, reconciling.currentBalance, reconciling.currency);
    const diffDec = toDecimal(diffStr);
    if (diffDec.isZero()) {
      toast.info('Balance already matches!');
      setReconciling(null);
      return;
    }
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type: diffDec.gt(0) ? 'income' : 'expense',
          accountId: reconciling.id,
          amount: diffDec.abs().toFixed(2),
          currency: reconciling.currency,
          date: new Date().toISOString(),
          description: 'Balance Reconciliation',
          notes: `Matched from ${reconciling.currentBalance} to ${actualBalance}`,
          source: 'web',
        }),
      });
      toast.success(`Adjusted ${reconciling.name} by ${formatCurrency(diffDec.abs().toFixed(2), reconciling.currency)}.`);
      setReconciling(null);
      setActualBalance('');
      loadAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reconciliation failed');
    }
  };

  const toggleArchive = async (acc: AccountDTO) => {
    try {
      await apiFetch(`/api/accounts/${acc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: !acc.isArchived }),
      });
      toast.success(acc.isArchived ? 'Account restored.' : 'Account archived.');
      loadAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleDelete = async (acc: AccountDTO) => {
    if (!window.confirm(`Delete "${acc.name}"? Only accounts without transactions can be deleted.`)) return;
    try {
      await apiFetch(`/api/accounts/${acc.id}`, { method: 'DELETE' });
      toast.success('Account deleted.');
      loadAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cannot delete account');
    }
  };

  return (
    <AppShell
      title="Accounts"
      subtitle="Multi-currency banks, cards, cash, and wallets"
      action={
        <Button variant="accent" size="sm" onClick={openCreate}>
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          New Account
        </Button>
      }
    >
      {showForm && (
        <Card className="p-6 mb-6 animate-sheet-up">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#1D1D1F] mb-4">
            {editing ? 'Edit Account' : 'Create Account'}
          </h2>
          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label>Name</Label>
              <Input required placeholder="e.g. HDFC Bank" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Type</Label>
              <Select
                value={type}
                onChange={(e) => setType(e.target.value as (typeof ACCOUNT_TYPES)[number]['value'])}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
            {!editing && (
              <>
                <div>
                  <Label>Currency</Label>
                  <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Opening Balance</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
              </>
            )}
            {type === 'credit_card' && (
              <>
                <div>
                  <Label>Statement Day (1–31)</Label>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    placeholder="e.g. 15"
                    value={statementDay}
                    onChange={(e) => setStatementDay(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
                <div>
                  <Label>Due Day (1–31)</Label>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    placeholder="e.g. 5"
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
              </>
            )}
            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2.5">
                <span className="text-[12px] font-medium text-[#6E6E73]">Finish</span>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      color === c ? 'ring-2 ring-offset-2 ring-[#0071E3] scale-110' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="accent" size="sm">
                  {editing ? 'Save Changes' : 'Create'}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      )}

      {reconciling && (
        <Card className="p-6 mb-6 animate-sheet-up border-[#0071E3]/25">
          <h2 className="text-[16px] font-semibold text-[#1D1D1F] mb-1">
            Match Bank Balance — {reconciling.name}
          </h2>
          <p className="text-[12.5px] text-[#6E6E73] mb-4">
            Khaata currently shows <strong className="tabular-nums">{formatCurrency(reconciling.currentBalance, reconciling.currency)}</strong>. Enter the exact balance from your bank app and we&apos;ll record the difference automatically.
          </p>
          <form onSubmit={handleReconcile} className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[180px]">
              <Label>Actual Balance ({reconciling.currency})</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                required
                value={actualBalance}
                onChange={(e) => setActualBalance(e.target.value)}
                className="tabular-nums"
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setReconciling(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent" size="sm">
                Adjust Balance
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <div className="py-12 text-center text-[13px] text-[#6E6E73]">Loading accounts…</div>
      ) : accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Wallet className="w-5 h-5" />}
            title="No accounts yet"
            description="Add your bank, card, cash, or wallet to track balances cleanly."
            action={
              <Button variant="accent" size="sm" onClick={openCreate}>
                <Plus className="w-4 h-4" />
                Create Account
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className={`rounded-[22px] p-5 text-white shadow-[0_10px_28px_-10px_rgba(0,0,0,0.22)] border border-white/10 flex flex-col justify-between min-h-[172px] transition-transform duration-200 hover:-translate-y-0.5 ${
                acc.isArchived ? 'opacity-55' : ''
              }`}
              style={{
                background: `linear-gradient(155deg, ${acc.color} 0%, #1D1D1F 120%)`,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold tracking-[-0.015em] truncate">
                    {acc.name}
                  </div>
                  <div className="text-[12px] text-white/60 capitalize mt-0.5">
                    {acc.type.replace('_', ' ')} · {acc.currency}
                  </div>
                </div>
                {acc.isArchived && <Badge tone="slate">Archived</Badge>}
              </div>

              <div className="my-4">
                <div className="text-[28px] font-bold tracking-[-0.03em] tabular-nums leading-none">
                  {formatCurrency(acc.currentBalance, acc.currency)}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/12">
                <span className="text-[11px] text-white/55 tabular-nums truncate">
                  {acc.type === 'credit_card' && acc.dueDay
                    ? `Bill due day ${acc.dueDay}${acc.statementDay ? ` · Stmt ${acc.statementDay}` : ''}`
                    : `Opening ${formatCurrency(acc.openingBalance, acc.currency)}`}
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    title="Match Bank Balance"
                    onClick={() => {
                      setReconciling(acc);
                      setActualBalance(acc.currentBalance);
                    }}
                    className="p-1.5 rounded-[8px] text-white/65 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <Scale className="w-3.5 h-3.5" />
                  </button>
                  <button
                    title="Edit"
                    onClick={() => openEdit(acc)}
                    className="p-1.5 rounded-[8px] text-white/65 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    title={acc.isArchived ? 'Restore' : 'Archive'}
                    onClick={() => toggleArchive(acc)}
                    className="p-1.5 rounded-[8px] text-white/65 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    {acc.isArchived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    title="Delete"
                    onClick={() => handleDelete(acc)}
                    className="p-1.5 rounded-[8px] text-white/65 hover:text-rose-300 hover:bg-white/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
