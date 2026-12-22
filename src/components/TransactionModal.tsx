'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Trash2, Copy, Camera } from 'lucide-react';
import { apiFetch } from '@/lib/client-api';
import { enqueuePendingTransaction } from '@/lib/offline-db';
import { generateIdempotencyKey } from '@/lib/sync';
import { SUPPORTED_CURRENCIES, getCurrencyMeta } from '@/lib/money';
import type { AccountDTO, CategoryDTO, TransactionDTO } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, SegmentedControl } from './ui/Primitives';
import { Picker } from './ui/Picker';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  initial?: TransactionDTO | null;
}

export function TransactionModal({ open, onClose, onSaved, accounts, categories, initial }: Props) {
  const { user, refreshPendingCount } = useAuth();
  const toast = useToast();

  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [manualRate, setManualRate] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setType(initial.type);
      setAmount(initial.originalAmount);
      setCurrency(initial.originalCurrency);
      setAccountId(initial.accountId);
      setToAccountId(initial.toAccountId || '');
      setCategoryId(initial.categoryId || '');
      setDate(initial.date.slice(0, 10));
      setDescription(initial.description || '');
      setNotes(initial.notes || '');
      setTagsText((initial.tags || []).join(', '));
      setManualRate(initial.isManualRate ? initial.exchangeRate : '');
      setReceiptUrl(initial.receiptUrl || '');
    } else {
      const defAcc = accounts.find((a) => a.id === user?.lastAccountId) || accounts[0];
      setType('expense');
      setAmount('');
      setAccountId(defAcc?.id || '');
      setCurrency(defAcc?.currency || user?.baseCurrency || 'INR');
      setToAccountId(accounts.find((a) => a.id !== defAcc?.id)?.id || '');
      const defCat =
        categories.find((c) => c.type === 'expense' && c.id === user?.lastExpenseCategoryId) ||
        categories.find((c) => c.type === 'expense');
      setCategoryId(defCat?.id || '');
      setDate(new Date().toISOString().slice(0, 10));
      setDescription('');
      setNotes('');
      setTagsText('');
      setManualRate('');
      setReceiptUrl('');
    }
  }, [open, initial, accounts, categories, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const filteredCats = categories.filter((c) => !c.isArchived && c.type === type);
  const showManualRate = user && currency !== user.baseCurrency;
  const amountColor =
    type === 'income' ? 'text-[#1F8A5B]' : type === 'expense' ? 'text-[#1D1D1F]' : 'text-[#0071E3]';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId) {
      toast.error('Please select an account.');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      toast.error('Enter an amount greater than zero.');
      return;
    }

    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      type,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId || null : null,
      categoryId: type === 'transfer' ? null : categoryId || null,
      amount,
      currency,
      manualExchangeRate: showManualRate && manualRate.trim() ? manualRate.trim() : null,
      date: new Date(`${date}T12:00:00`).toISOString(),
      description,
      notes,
      tags,
      receiptUrl,
      source: 'web' as const,
    };

    setSaving(true);
    try {
      if (initial) {
        await apiFetch(`/api/transactions/${initial.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast.success('Transaction updated.');
      } else {
        const idempotencyKey = generateIdempotencyKey();
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          await enqueuePendingTransaction({
            idempotencyKey,
            payload: { ...payload, source: 'offline_sync' },
            displayAccountName: accounts.find((a) => a.id === accountId)?.name,
            displayCategoryName: categories.find((c) => c.id === categoryId)?.name,
            createdAt: new Date().toISOString(),
            attempts: 0,
          });
          await refreshPendingCount();
          toast.warning('Saved offline. Will sync automatically.');
        } else {
          await apiFetch('/api/transactions', {
            method: 'POST',
            body: JSON.stringify({ ...payload, idempotencyKey }),
          });
          toast.success('Transaction added.');
        }
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save transaction');
    } finally {
      setSaving(false);
    }
  };

  const handleReceiptPick = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 800;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setReceiptUrl(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleDelete = async () => {
    if (!initial) return;
    const snapshot = { ...initial };
    setDeleting(true);
    try {
      await apiFetch(`/api/transactions/${initial.id}`, { method: 'DELETE' });
      onSaved();
      onClose();
      toast.undo('Transaction deleted', async () => {
        try {
          await apiFetch('/api/transactions', {
            method: 'POST',
            body: JSON.stringify({
              type: snapshot.type,
              accountId: snapshot.accountId,
              toAccountId: snapshot.toAccountId,
              categoryId: snapshot.categoryId,
              amount: snapshot.originalAmount,
              currency: snapshot.originalCurrency,
              date: snapshot.date,
              description: snapshot.description,
              notes: snapshot.notes,
              tags: snapshot.tags,
              receiptUrl: snapshot.receiptUrl || '',
              idempotencyKey: generateIdempotencyKey(),
              source: 'web',
            }),
          });
          toast.success('Restored.');
          onSaved();
        } catch {
          toast.error('Could not undo delete.');
        }
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete transaction');
    } finally {
      setDeleting(false);
    }
  };

  const handleDuplicate = async () => {
    if (!initial) return;
    setSaving(true);
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type: initial.type,
          accountId: initial.accountId,
          toAccountId: initial.toAccountId,
          categoryId: initial.categoryId,
          amount: initial.originalAmount,
          currency: initial.originalCurrency,
          date: new Date().toISOString(),
          description: initial.description,
          notes: initial.notes,
          tags: initial.tags,
          idempotencyKey: generateIdempotencyKey(),
          source: 'web',
        }),
      });
      toast.success('Duplicated for today.');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to duplicate');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center bg-black/35 backdrop-blur-[6px] p-3 pt-4 sm:p-4 overflow-y-auto animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#F5F5F7] w-full sm:max-w-[460px] rounded-[28px] shadow-[0_24px_64px_rgba(0,0,0,0.22)] max-h-[calc(100dvh-2rem)] overflow-y-auto no-scrollbar animate-sheet-up">
        {/* Grabber handle on mobile */}
        <div className="sm:hidden flex justify-center pt-2.5">
          <div className="w-9 h-1 rounded-full bg-black/15" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 sticky top-0 bg-[#F5F5F7]/90 backdrop-blur-xl z-10">
          <button
            type="button"
            onClick={onClose}
            className="text-[15px] font-medium text-[#0071E3] hover:opacity-75 transition cursor-pointer"
          >
            Cancel
          </button>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
            {initial ? 'Edit Entry' : 'New Entry'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-7 h-7 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-[#6E6E73] transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 pb-6 space-y-4">
          {/* Segmented Control */}
          <SegmentedControl
            className="w-full"
            value={type}
            onChange={(t) => {
              setType(t);
              if (t !== 'transfer') {
                const first = categories.find((c) => !c.isArchived && c.type === t);
                setCategoryId(first?.id || '');
              }
            }}
            options={[
              { value: 'expense', label: 'Expense' },
              { value: 'income', label: 'Income' },
              { value: 'transfer', label: 'Transfer' },
            ]}
          />

          {/* Centered Hero Amount Input */}
          <div className="bg-white rounded-[22px] border border-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] px-4 py-6 text-center">
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-[28px] font-medium text-[#AEAEB2]">
                {getCurrencyMeta(currency).symbol}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={`w-48 sm:w-56 text-[44px] leading-none font-bold tracking-[-0.03em] tabular-nums text-center bg-transparent focus:outline-none placeholder:text-[#D1D1D6] ${amountColor}`}
              />
            </div>
            <div className="mt-3 flex justify-center">
              <Picker
                pill
                align="center"
                value={currency}
                onChange={setCurrency}
                options={SUPPORTED_CURRENCIES.map((c) => ({
                  value: c.code,
                  label: `${c.code} · ${c.symbol}`,
                  sublabel: c.name,
                }))}
              />
            </div>
          </div>

          {/* Grouped Apple Settings-Style Form Rows */}
          <div className="bg-white rounded-[18px] border border-black/[0.05] divide-y divide-black/[0.06]">
            <div className="flex items-center justify-between px-4 py-3 gap-3">
              <span className="text-[14px] font-medium text-[#1D1D1F] shrink-0">
                {type === 'transfer' ? 'From' : 'Account'}
              </span>
              <Picker
                value={accountId}
                placeholder="Select account"
                onChange={(id) => {
                  setAccountId(id);
                  const acc = accounts.find((a) => a.id === id);
                  if (acc && !initial) setCurrency(acc.currency);
                }}
                options={accounts.map((a) => ({
                  value: a.id,
                  label: a.name,
                  sublabel: `${a.type.replace('_', ' ')} · ${a.currency}`,
                  dotColor: a.color,
                }))}
              />
            </div>

            {type === 'transfer' && (
              <div className="flex items-center justify-between px-4 py-3 gap-3">
                <span className="text-[14px] font-medium text-[#1D1D1F] shrink-0">To</span>
                <Picker
                  value={toAccountId}
                  placeholder="Select destination"
                  onChange={setToAccountId}
                  options={accounts
                    .filter((a) => a.id !== accountId)
                    .map((a) => ({
                      value: a.id,
                      label: a.name,
                      sublabel: `${a.type.replace('_', ' ')} · ${a.currency}`,
                      dotColor: a.color,
                    }))}
                />
              </div>
            )}

            {type !== 'transfer' && (
              <div className="flex items-center justify-between px-4 py-3 gap-3">
                <span className="text-[14px] font-medium text-[#1D1D1F] shrink-0">Category</span>
                <Picker
                  value={categoryId}
                  placeholder="Uncategorized"
                  onChange={setCategoryId}
                  options={[
                    { value: '', label: 'Uncategorized', dotColor: '#AEAEB2' },
                    ...filteredCats.map((c) => ({
                      value: c.id,
                      label: c.name,
                      dotColor: c.color,
                    })),
                  ]}
                />
              </div>
            )}

            <div className="flex items-center justify-between px-4 py-3 gap-3">
              <span className="text-[14px] font-medium text-[#1D1D1F] shrink-0">Date</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="text-[14px] text-[#6E6E73] bg-transparent text-right focus:outline-none cursor-pointer tabular-nums"
              />
            </div>

            {showManualRate && (
              <div className="flex items-center justify-between px-4 py-3 gap-3">
                <span className="text-[13px] font-medium text-[#1D1D1F] shrink-0">
                  Rate (1 {currency} → {user?.baseCurrency})
                </span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Auto"
                  value={manualRate}
                  onChange={(e) => setManualRate(e.target.value)}
                  className="w-28 text-[14px] text-[#1D1D1F] placeholder:text-[#AEAEB2] bg-transparent text-right focus:outline-none tabular-nums"
                />
              </div>
            )}
          </div>

          {/* Description / Tags / Notes Group */}
          <div className="bg-white rounded-[18px] border border-black/[0.05] divide-y divide-black/[0.06] overflow-hidden">
            <input
              placeholder="Title or merchant (e.g. Whole Foods)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-3 text-[14px] text-[#1D1D1F] placeholder:text-[#AEAEB2] bg-transparent focus:outline-none"
            />
            <input
              placeholder="Tags (comma separated)"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="w-full px-4 py-3 text-[14px] text-[#1D1D1F] placeholder:text-[#AEAEB2] bg-transparent focus:outline-none"
            />
            <input
              placeholder="Add a note..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-3 text-[14px] text-[#1D1D1F] placeholder:text-[#AEAEB2] bg-transparent focus:outline-none"
            />
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-[13px] font-medium text-[#0071E3] cursor-pointer">
                <Camera className="w-4 h-4" />
                {receiptUrl ? 'Replace receipt photo' : 'Attach receipt photo'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleReceiptPick(e.target.files?.[0] || null)}
                />
              </label>
              {receiptUrl && (
                <button
                  type="button"
                  onClick={() => setReceiptUrl('')}
                  className="text-[12px] font-medium text-[#C8373B] cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            {receiptUrl && (
              <div className="p-3 bg-[#F5F5F7]/60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={receiptUrl} alt="Receipt" className="max-h-40 rounded-[12px] mx-auto object-contain" />
              </div>
            )}
          </div>

          <Button
            type="submit"
            variant="accent"
            size="lg"
            className="w-full"
            disabled={saving || deleting}
          >
            {saving ? 'Saving…' : initial ? 'Save Changes' : `Add ${type === 'income' ? 'Income' : type === 'transfer' ? 'Transfer' : 'Expense'}`}
          </Button>

          {initial && (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handleDuplicate}
                disabled={saving || deleting}
              >
                <Copy className="w-4 h-4" />
                Duplicate
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                onClick={handleDelete}
                disabled={saving || deleting}
              >
                <Trash2 className="w-4 h-4" />
                {deleting ? 'Deleting…' : 'Delete'}
              </Button>
            </div>
          )}
        </form>
      </div>
    </div>,
    document.body
  );
}
