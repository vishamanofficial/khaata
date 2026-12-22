'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ChevronLeft, WifiOff, Smartphone, Mic, Sparkles, Plus } from 'lucide-react';
import { apiFetch } from '@/lib/client-api';
import { evaluateSimpleExpression, parseNaturalEntry } from '@/lib/nl-parser';
import {
  cacheWorkspaceMeta,
  enqueuePendingTransaction,
  getCachedWorkspaceMeta,
} from '@/lib/offline-db';
import { generateIdempotencyKey } from '@/lib/sync';
import { SUPPORTED_CURRENCIES, getCurrencyMeta, formatCurrency } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, SegmentedControl } from '@/components/ui/Primitives';
import { Picker } from '@/components/ui/Picker';
import type { AccountDTO, CategoryDTO, TemplateDTO, TransactionDTO } from '@/lib/types';

export default function QuickAddPage() {
  const { user, loading, isOnline, refreshPendingCount } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [templates, setTemplates] = useState<TemplateDTO[]>([]);
  const [recentTxs, setRecentTxs] = useState<TransactionDTO[]>([]);
  const [nlText, setNlText] = useState('');
  const [listening, setListening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMode, setSavedMode] = useState<'server' | 'offline' | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState<{ amount: string; type: string; at: number } | null>(null);

  const computedAmount = evaluateSimpleExpression(amount);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login?next=/quick-add');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    const applyDefaults = (accs: AccountDTO[], cats: CategoryDTO[]) => {
      setAccounts(accs);
      setCategories(cats);
      const lastAcc = accs.find((a) => a.id === user.lastAccountId) || accs[0];
      if (lastAcc) {
        setAccountId(lastAcc.id);
        setCurrency(lastAcc.currency);
      } else {
        setCurrency(user.baseCurrency || 'INR');
      }
      const lastCat =
        cats.find((c) => c.type === 'expense' && c.id === user.lastExpenseCategoryId) ||
        cats.find((c) => c.type === 'expense');
      if (lastCat) setCategoryId(lastCat.id);
    };

    Promise.all([
      apiFetch<{ accounts: AccountDTO[] }>('/api/accounts'),
      apiFetch<{ categories: CategoryDTO[] }>('/api/categories'),
      apiFetch<{ templates: TemplateDTO[] }>('/api/templates').catch(() => ({ templates: [] })),
      apiFetch<{ transactions: TransactionDTO[] }>('/api/transactions?limit=50').catch(() => ({ transactions: [] })),
    ])
      .then(async ([aRes, cRes, tRes, txRes]) => {
        const accs = aRes.accounts || [];
        const cats = cRes.categories || [];
        applyDefaults(accs, cats);
        setTemplates(tRes.templates || []);
        setRecentTxs(txRes.transactions || []);
        await cacheWorkspaceMeta(user.id, accs, cats);

        // Apply URL query parameters for iOS Shortcuts / Back Tap integration
        if (typeof window !== 'undefined') {
          const sp = new URLSearchParams(window.location.search);
          const qText = sp.get('text');
          const qAmount = sp.get('amount');
          const qDesc = sp.get('desc');
          const qType = sp.get('type');
          if (qText) {
            setNlText(qText);
            const parsed = parseNaturalEntry(qText, accs, cats);
            if (parsed) {
              setType(parsed.type);
              setAmount(parsed.amount);
              if (parsed.accountId) setAccountId(parsed.accountId);
              if (parsed.categoryId) setCategoryId(parsed.categoryId);
              if (parsed.description) setDescription(parsed.description);
            }
          } else {
            if (qType === 'income' || qType === 'expense') setType(qType);
            if (qAmount) setAmount(qAmount);
            if (qDesc) setDescription(qDesc);
          }
        }
      })
      .catch(async () => {
        const cached = await getCachedWorkspaceMeta(user.id);
        applyDefaults(cached.accounts, cached.categories);
      });
  }, [user]);

  const filteredCats = categories.filter((c) => !c.isArchived && c.type === type);

  const handleTypeSwitch = (next: 'expense' | 'income') => {
    setType(next);
    const preferredId = next === 'expense' ? user?.lastExpenseCategoryId : user?.lastIncomeCategoryId;
    const pick =
      categories.find((c) => !c.isArchived && c.type === next && c.id === preferredId) ||
      categories.find((c) => !c.isArchived && c.type === next);
    setCategoryId(pick?.id || '');
  };

  const handleParseText = (input: string) => {
    setNlText(input);
    const parsed = parseNaturalEntry(input, accounts, categories);
    if (!parsed) return;
    setType(parsed.type);
    setAmount(parsed.amount);
    if (parsed.accountId) setAccountId(parsed.accountId);
    if (parsed.categoryId) setCategoryId(parsed.categoryId);
    if (parsed.description) setDescription(parsed.description);
  };

  const handleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      toast.info('Voice input is not supported in this browser. Type naturally instead.');
      return;
    }
    const rec = new SR();
    rec.lang = 'en-IN';
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript || '';
      handleParseText(transcript);
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleUseTemplate = (t: TemplateDTO) => {
    setType(t.type);
    setAmount(t.amount);
    setCurrency(t.currency);
    setAccountId(t.accountId);
    setCategoryId(t.categoryId || '');
    setDescription(t.description || t.name);
    setSavedMode(null);
  };

  const handleSaveTemplate = async () => {
    if (!amount || !accountId) {
      toast.info('Enter an amount and account first to pin a preset.');
      return;
    }
    const label = description.trim() || `${type === 'expense' ? 'Expense' : 'Income'} ${formatCurrency(amount, currency)}`;
    try {
      const res = await apiFetch<{ template: TemplateDTO }>('/api/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: label.slice(0, 32),
          type,
          amount,
          currency,
          accountId,
          categoryId: categoryId || null,
          description: label,
        }),
      });
      if (res.template) setTemplates((prev) => [...prev, res.template]);
      toast.success('Pinned as 1-tap preset.');
    } catch {
      toast.error('Could not save preset.');
    }
  };

  const handleDescriptionChange = (val: string) => {
    setDescription(val);
    const trimmed = val.trim().toLowerCase();
    if (trimmed.length >= 3 && recentTxs.length > 0) {
      const match = recentTxs.find(
        (t) =>
          t.type === type &&
          t.description &&
          t.description.toLowerCase().includes(trimmed) &&
          t.categoryId
      );
      if (match?.categoryId) setCategoryId(match.categoryId);
      if (match?.accountId) setAccountId(match.accountId);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedAmount = computedAmount || amount.trim();
    if (!resolvedAmount || Number(resolvedAmount) <= 0 || Number.isNaN(Number(resolvedAmount))) {
      toast.error('Enter an amount greater than zero.');
      return;
    }
    if (!accountId) {
      toast.error('Create an account first.');
      return;
    }

    // Soft duplicate-entry guard (10 minutes)
    const isRecentDup =
      lastSubmitted &&
      lastSubmitted.type === type &&
      lastSubmitted.amount === resolvedAmount &&
      Date.now() - lastSubmitted.at < 10 * 60 * 1000;
    if (isRecentDup && !window.confirm(`You just logged ${formatCurrency(resolvedAmount, currency)}. Save it again?`)) {
      return;
    }

    const idempotencyKey = generateIdempotencyKey();
    const payload = {
      type,
      accountId,
      categoryId: categoryId || null,
      amount: resolvedAmount,
      currency,
      date: new Date(`${date}T12:00:00`).toISOString(),
      description: description.trim(),
      source: 'quick_add' as const,
      idempotencyKey,
    };

    setSaving(true);
    try {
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
        setSavedMode('offline');
      } else {
        await apiFetch('/api/transactions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSavedMode('server');
      }
      setLastSubmitted({ amount: resolvedAmount, type, at: Date.now() });
      setAmount('');
      setDescription('');
    } catch {
      await enqueuePendingTransaction({
        idempotencyKey,
        payload: { ...payload, source: 'offline_sync' },
        displayAccountName: accounts.find((a) => a.id === accountId)?.name,
        displayCategoryName: categories.find((c) => c.id === categoryId)?.name,
        createdAt: new Date().toISOString(),
        attempts: 0,
      });
      await refreshPendingCount();
      setSavedMode('offline');
      setLastSubmitted({ amount: resolvedAmount, type, at: Date.now() });
      setAmount('');
      setDescription('');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7]">
        <div className="w-6 h-6 border-2 border-[#1D1D1F] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F7] flex flex-col safe-top safe-bottom">
      <header className="apple-canvas-glass sticky top-0 z-10 px-4 py-3 flex items-center justify-between border-b border-black/[0.06]">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-0.5 text-[15px] font-medium text-[#0071E3] hover:opacity-75 transition"
        >
          <ChevronLeft className="w-5 h-5 -ml-1" />
          Back
        </Link>
        <div className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
          Quick Add
        </div>
        <button
          onClick={() => setShowGuide((s) => !s)}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[#0071E3] cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          Setup
        </button>
      </header>

      <main className="flex-1 max-w-[440px] w-full mx-auto px-5 py-6 space-y-5 animate-page-enter">
        {!isOnline && (
          <div className="flex items-center gap-2 rounded-[14px] bg-[#FDF6E9] border border-[#B26A00]/15 px-3.5 py-2.5 text-[12px] text-[#B26A00] font-medium">
            <WifiOff className="w-4 h-4 shrink-0" />
            Offline — entries save safely and sync automatically.
          </div>
        )}

        {showGuide && (
          <div className="apple-surface rounded-[20px] p-5 text-[13px] text-[#6E6E73] space-y-2 animate-sheet-up">
            <div className="font-semibold text-[#1D1D1F]">iPhone Back Tap Setup</div>
            <p>1. In Safari, tap <strong>Share → Add to Home Screen</strong>.</p>
            <p>2. In <strong>Shortcuts</strong>, add <strong>Open URLs</strong> pointing to this <code>/quick-add</code> page.</p>
            <p>3. Go to <strong>Settings → Accessibility → Touch → Back Tap → Double Tap</strong> and pick your Shortcut.</p>
          </div>
        )}

        {savedMode && (
          <div className="rounded-[18px] bg-[#EBF7F1] border border-[#1F8A5B]/15 p-4 flex items-center justify-between gap-3 animate-sheet-up">
            <div className="flex items-center gap-2.5 text-[13px] text-[#1F8A5B] font-semibold">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              {savedMode === 'server' ? 'Saved successfully.' : 'Saved offline — queued to sync.'}
            </div>
            <button
              onClick={() => setSavedMode(null)}
              className="text-[12px] font-semibold text-[#1F8A5B] underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {/* Smart Voice / Natural Language Quick Input */}
        <div className="apple-surface rounded-[18px] px-3.5 py-2.5 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#0071E3] shrink-0" />
          <input
            value={nlText}
            onChange={(e) => handleParseText(e.target.value)}
            placeholder='Paste SMS or type "paid 350 for lunch hdfc"'
            className="flex-1 text-[13px] text-[#1D1D1F] placeholder:text-[#AEAEB2] bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={handleVoice}
            aria-label="Voice entry"
            className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
              listening ? 'bg-[#C8373B] text-white animate-pulse' : 'bg-[#F2F2F7] text-[#1D1D1F] hover:bg-[#E8E8ED]'
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
        </div>

        {/* 1-Tap Pinned Presets */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleUseTemplate(t)}
              className="px-3 py-1.5 rounded-full bg-white border border-black/[0.08] text-[12px] font-medium text-[#1D1D1F] whitespace-nowrap hover:border-[#0071E3] transition cursor-pointer shrink-0"
            >
              {t.name} · {formatCurrency(t.amount, t.currency)}
            </button>
          ))}
          <button
            type="button"
            onClick={handleSaveTemplate}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0071E3]/[0.08] text-[12px] font-semibold text-[#0071E3] whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-3 h-3" /> Pin preset
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <SegmentedControl
            className="w-full"
            value={type}
            onChange={handleTypeSwitch}
            options={[
              { value: 'expense', label: 'Expense' },
              { value: 'income', label: 'Income' },
            ]}
          />

          {/* Large Centered Amount Card */}
          <div className="apple-surface rounded-[24px] px-4 py-8 text-center">
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-[32px] font-medium text-[#AEAEB2]">
                {getCurrencyMeta(currency).symbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                required
                autoFocus
                placeholder="0"
                value={amount}
                onChange={(e) => {
                  setSavedMode(null);
                  setAmount(e.target.value);
                }}
                onBlur={() => {
                  if (computedAmount) setAmount(computedAmount);
                }}
                className={`w-56 text-[48px] leading-none font-bold tracking-[-0.04em] tabular-nums text-center bg-transparent focus:outline-none placeholder:text-[#D1D1D6] ${
                  type === 'income' ? 'text-[#1F8A5B]' : 'text-[#1D1D1F]'
                }`}
              />
            </div>
            {computedAmount && (
              <div className="mt-2 text-[13px] font-semibold text-[#0071E3] tabular-nums">
                = {formatCurrency(computedAmount, currency)}
              </div>
            )}
            <div className="mt-4 flex justify-center">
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

          {/* Apple Settings-Style Grouped Rows */}
          <div className="apple-surface rounded-[20px] divide-y divide-black/[0.06]">
            <div className="flex items-center justify-between px-4 py-3.5 gap-3">
              <span className="text-[14px] font-medium text-[#1D1D1F]">Account</span>
              <Picker
                value={accountId}
                placeholder="Select"
                onChange={(id) => {
                  setAccountId(id);
                  const acc = accounts.find((a) => a.id === id);
                  if (acc) setCurrency(acc.currency);
                }}
                options={accounts.map((a) => ({
                  value: a.id,
                  label: a.name,
                  sublabel: `${a.type.replace('_', ' ')} · ${a.currency}`,
                  dotColor: a.color,
                }))}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3.5 gap-3">
              <span className="text-[14px] font-medium text-[#1D1D1F]">Category</span>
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

            <div className="flex items-center justify-between px-4 py-3.5 gap-3">
              <span className="text-[14px] font-medium text-[#1D1D1F]">Date</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="text-[14px] text-[#6E6E73] bg-transparent text-right focus:outline-none tabular-nums cursor-pointer"
              />
            </div>

            <input
              placeholder="Note (coffee, cab, lunch…)"
              value={description}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              className="w-full px-4 py-3.5 text-[14px] text-[#1D1D1F] placeholder:text-[#AEAEB2] bg-transparent focus:outline-none"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            variant={type === 'income' ? 'emerald' : 'accent'}
            className="w-full py-3.5"
            disabled={saving || accounts.length === 0}
          >
            {saving ? 'Saving…' : `Save ${type === 'expense' ? 'Expense' : 'Income'}`}
          </Button>
        </form>
      </main>
    </div>
  );
}
