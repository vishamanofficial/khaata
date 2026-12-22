'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Eye,
  EyeOff,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  ChevronRight,
  RefreshCw,
  Tag,
  BarChart3,
  Wallet,
  CalendarClock,
  Repeat,
  PieChart,
  Flag,
  Users,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import { TransactionModal } from '@/components/TransactionModal';
import {
  Badge,
  Button,
  Card,
  SectionHeader,
  SegmentedControl,
  Skeleton,
} from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { cacheWorkspaceMeta } from '@/lib/offline-db';
import { formatCurrency } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { AccountDTO, CategoryDTO, DashboardAnalyticsDTO, TransactionDTO } from '@/lib/types';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { user, pendingCount } = useAuth();
  const toast = useToast();
  const [preset, setPreset] = useState<'week' | 'month' | 'year'>('month');
  const [hideBalance, setHideBalance] = useState(false);
  const [data, setData] = useState<DashboardAnalyticsDTO | null>(null);
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TransactionDTO | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [analyticsRes, accRes, catRes] = await Promise.all([
        apiFetch<DashboardAnalyticsDTO>(`/api/analytics?preset=${preset}`),
        apiFetch<{ accounts: AccountDTO[] }>('/api/accounts'),
        apiFetch<{ categories: CategoryDTO[] }>('/api/categories'),
      ]);
      setData(analyticsRes);
      setAccounts(accRes.accounts || []);
      setCategories(catRes.categories || []);
      await cacheWorkspaceMeta(user.id, accRes.accounts || [], catRes.categories || []);
    } catch {
      // handled gracefully when offline
    } finally {
      setLoading(false);
    }
  }, [user, preset]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const base = data?.baseCurrency || user?.baseCurrency || 'INR';
  const uncategorizedCount = (data?.recentTransactions || []).filter(
    (t) => t.type !== 'transfer' && !t.categoryId
  ).length;
  const masked = (val: string) => (hideBalance ? '••••••' : formatCurrency(val, base));
  const chartData =
    preset === 'year'
      ? (data?.charts.monthlyHistory || []).map((m) => ({
          label: m.month,
          income: m.income,
          expense: m.expense,
        }))
      : (data?.charts.dailyTrends || []).map((d) => ({
          label: d.date,
          income: d.income,
          expense: d.expense,
        }));

  const firstName = user?.name?.split(' ')[0] || 'there';

  return (
    <AppShell title="Overview" hideHeader>
      {/* Calm Greeting Header */}
      <div className="flex items-end justify-between pt-4 pb-6 safe-top">
        <div>
          <p className="text-[13px] font-medium text-[#6E6E73]">{getGreeting()}</p>
          <h1 className="text-[30px] sm:text-[34px] font-bold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
            {firstName}
          </h1>
        </div>
        <Button
          variant="accent"
          size="sm"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="h-9 px-4"
        >
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          <span>Add</span>
        </Button>
      </div>

      {loading && !data ? (
        <div className="space-y-4">
          <Skeleton className="h-[190px] rounded-[24px]" />
          <div className="grid grid-cols-2 gap-4">
            <Skeleton className="h-[104px] rounded-[20px]" />
            <Skeleton className="h-[104px] rounded-[20px]" />
          </div>
          <Skeleton className="h-[260px] rounded-[20px]" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Grid: Apple Wallet Hero Card + Income/Expense Pair */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="wallet-hero rounded-[24px] p-6 text-white lg:col-span-7 flex flex-col justify-between min-h-[192px]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-medium tracking-[0.02em] text-white/60">
                    Total Balance
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-white/75">
                    {base}
                  </span>
                </div>
                <button
                  onClick={() => setHideBalance((v) => !v)}
                  aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 transition-colors cursor-pointer"
                >
                  {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="text-[36px] sm:text-[42px] font-bold tracking-[-0.035em] leading-none tabular-nums my-4 truncate">
                {masked(data?.summary.totalBalance || '0')}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3.5 border-t border-white/10 text-[12px]">
                <span className="text-white/60 flex items-center gap-1.5 tabular-nums">
                  <Wallet className="w-3.5 h-3.5" />
                  {data?.summary.spentToday !== undefined
                    ? `Today ${masked(data.summary.spentToday)}`
                    : `${accounts.length} active account${accounts.length === 1 ? '' : 's'}`}
                </span>
                <span className="text-white/85 font-medium tabular-nums">
                  {data?.summary.dailySafeToSpend
                    ? `${masked(data.summary.dailySafeToSpend)}/day left (${data.summary.daysLeftInMonth}d)`
                    : data?.summary.safeToSpend
                    ? `Safe ${masked(data.summary.safeToSpend)}`
                    : `Net ${masked(data?.summary.netSavings || '0')}`}
                </span>
              </div>
            </section>

            <div className="lg:col-span-5 grid grid-cols-2 lg:grid-cols-1 gap-4">
              <Card className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[#6E6E73]">
                    {preset === 'year' ? 'Yearly' : preset === 'week' ? 'Weekly' : 'Monthly'} Income
                  </div>
                  <div className="text-[20px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#1D1D1F] tabular-nums mt-1 truncate">
                    {masked(data?.summary.totalIncome || '0')}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#EBF7F1] text-[#1F8A5B] flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-5 h-5" />
                </div>
              </Card>

              <Card className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[#6E6E73]">
                    {preset === 'year' ? 'Yearly' : preset === 'week' ? 'Weekly' : 'Monthly'} Expenses
                  </div>
                  <div className="text-[20px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#1D1D1F] tabular-nums mt-1 truncate">
                    {masked(data?.summary.totalExpenses || '0')}
                  </div>
                  {data?.insights?.expenseDeltaPct !== null && data?.insights?.expenseDeltaPct !== undefined && (
                    <div className={`text-[11px] font-semibold mt-1 ${data.insights.expenseDeltaPct > 0 ? 'text-[#C8373B]' : 'text-[#1F8A5B]'}`}>
                      {data.insights.expenseDeltaPct > 0 ? `+${data.insights.expenseDeltaPct}%` : `${data.insights.expenseDeltaPct}%`} vs last month
                    </div>
                  )}
                </div>
                <div className="w-10 h-10 rounded-full bg-[#FDF0F0] text-[#C8373B] flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
              </Card>
            </div>
          </div>

          {/* Quick Mobile Shortcuts (surfaces tools hidden from bottom bar) */}
          <section className="lg:hidden">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 no-scrollbar">
              {[
                { href: '/accounts', label: 'Accounts', icon: Wallet },
                { href: '/budgets', label: 'Budgets', icon: PieChart },
                { href: '/recurring', label: 'Recurring', icon: Repeat },
                { href: '/goals', label: 'Goals', icon: Flag },
                { href: '/debts', label: 'Splits', icon: Users },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-black/[0.06] text-[12.5px] font-medium text-[#1D1D1F] shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.03)] active:scale-95 transition-transform"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#0071E3]" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Needs Attention (real items only) */}
          {(pendingCount > 0 || uncategorizedCount > 0 || (data?.summary.upcomingBillsList?.length || 0) > 0) && (
            <section>
              <SectionHeader title="Needs Attention" />
              <Card className="divide-y divide-black/[0.06] overflow-hidden">
                {pendingCount > 0 && (
                  <Link
                    href="/transactions"
                    className="flex items-center justify-between px-5 py-3.5 hover:bg-black/[0.02] transition-colors"
                  >
                    <span className="flex items-center gap-3 text-[14px] font-medium text-[#1D1D1F]">
                      <RefreshCw className="w-4 h-4 text-[#B26A00]" />
                      Offline transactions waiting to sync
                    </span>
                    <Badge tone="amber">{pendingCount}</Badge>
                  </Link>
                )}
                {uncategorizedCount > 0 && (
                  <Link
                    href="/transactions?uncategorized=1"
                    className="flex items-center justify-between px-5 py-3.5 hover:bg-black/[0.02] transition-colors"
                  >
                    <span className="flex items-center gap-3 text-[14px] font-medium text-[#1D1D1F]">
                      <Tag className="w-4 h-4 text-[#0071E3]" />
                      Uncategorized entries
                    </span>
                    <Badge tone="blue">{uncategorizedCount}</Badge>
                  </Link>
                )}
                {data?.summary.upcomingBillsList?.slice(0, 4).map((bill) => (
                  <div
                    key={`${bill.kind}-${bill.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CalendarClock
                        className={`w-4 h-4 shrink-0 ${
                          bill.isDueTodayOrPast ? 'text-[#C8373B]' : 'text-[#B26A00]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#1D1D1F] truncate">
                          {bill.name}
                        </div>
                        <div className="text-[11.5px] text-[#6E6E73]">
                          {bill.isDueTodayOrPast ? 'Due now' : `Due ${bill.dueDate.slice(0, 10)}`}
                          {' · '}
                          <span className="tabular-nums font-medium">
                            {hideBalance ? '•••' : formatCurrency(bill.amount, bill.currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                    {bill.kind === 'recurring' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          try {
                            await apiFetch(`/api/recurring/${bill.id}`, {
                              method: 'POST',
                              body: JSON.stringify({ action: 'confirm' }),
                            });
                            toast.success(`Logged ${bill.name}.`);
                            loadData();
                          } catch {
                            toast.error('Could not log bill.');
                          }
                        }}
                      >
                        <Check className="w-3.5 h-3.5" />
                        Log
                      </Button>
                    ) : (
                      <Link href="/accounts">
                        <Badge tone={bill.isDueTodayOrPast ? 'rose' : 'amber'}>Card</Badge>
                      </Link>
                    )}
                  </div>
                ))}
              </Card>
            </section>
          )}

          {/* Budget Progress (if overall or active budgets exist) */}
          {data?.summary.overallBudget && (
            <section>
              <SectionHeader
                title="Budget Progress"
                action={
                  <Link href="/budgets" className="text-[12px] font-medium text-[#0071E3] hover:underline">
                    Manage
                  </Link>
                }
              />
              <Card className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <div className="text-[15px] font-semibold text-[#1D1D1F]">
                      {data.summary.overallBudget.name}
                    </div>
                    <div className="text-[12px] text-[#6E6E73] tabular-nums mt-0.5">
                      {formatCurrency(data.summary.overallBudget.spent, base)} of{' '}
                      {formatCurrency(data.summary.overallBudget.limit, base)}
                    </div>
                  </div>
                  <Badge
                    tone={
                      data.summary.overallBudget.isOverBudget
                        ? 'rose'
                        : data.summary.overallBudget.utilization >= 80
                        ? 'amber'
                        : 'emerald'
                    }
                  >
                    {data.summary.overallBudget.utilization}%
                  </Badge>
                </div>
                <div className="h-2 w-full rounded-full bg-[#F2F2F7] overflow-hidden relative">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      data.summary.overallBudget.isOverBudget
                        ? 'bg-[#C8373B]'
                        : data.summary.overallBudget.paceStatus === 'fast'
                        ? 'bg-[#B26A00]'
                        : 'bg-[#1F8A5B]'
                    }`}
                    style={{ width: `${Math.min(100, data.summary.overallBudget.utilization)}%` }}
                  />
                  {typeof data.summary.overallBudget.pacePct === 'number' && (
                    <div
                      title={`Month elapsed: ${data.summary.overallBudget.pacePct}%`}
                      className="absolute top-0 bottom-0 w-0.5 bg-[#1D1D1F]/40"
                      style={{ left: `${Math.min(99, data.summary.overallBudget.pacePct)}%` }}
                    />
                  )}
                </div>
                {typeof data.summary.overallBudget.pacePct === 'number' && (
                  <div className="mt-2 flex items-center justify-between text-[11.5px] text-[#6E6E73]">
                    <span>
                      {data.summary.overallBudget.paceStatus === 'over'
                        ? 'Over budget for this period'
                        : data.summary.overallBudget.paceStatus === 'fast'
                        ? `Spending faster than pace (${data.summary.overallBudget.pacePct}% of period elapsed)`
                        : `On track (${data.summary.overallBudget.pacePct}% of period elapsed)`}
                    </span>
                    <span className="tabular-nums font-medium">
                      {formatCurrency(data.summary.overallBudget.remaining, base)} left
                    </span>
                  </div>
                )}
              </Card>
            </section>
          )}

          {/* Cashflow Chart & Spending Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="p-5 sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                    Cashflow
                  </h2>
                  <p className="text-[12px] text-[#6E6E73] mt-0.5">
                    Savings rate: <span className="font-semibold text-[#1D1D1F] tabular-nums">{data?.summary.savingsRate ?? 0}%</span>
                  </p>
                </div>
                <SegmentedControl
                  value={preset}
                  onChange={setPreset}
                  options={[
                    { value: 'week', label: 'Week' },
                    { value: 'month', label: 'Month' },
                    { value: 'year', label: 'Year' },
                  ]}
                />
              </div>

              {chartData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="w-11 h-11 rounded-[14px] bg-[#F2F2F7] text-[#8E8E93] flex items-center justify-center mb-3">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div className="text-[14px] font-semibold text-[#1D1D1F]">No activity yet</div>
                  <p className="text-[12px] text-[#6E6E73] mt-0.5">
                    Record income or expenses to see cashflow trends.
                  </p>
                </div>
              ) : (
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} barGap={4}>
                      <CartesianGrid strokeDasharray="2 4" stroke="rgba(0,0,0,0.05)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#8E8E93' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis hide />
                      <Tooltip
                        cursor={{ fill: 'rgba(0,0,0,0.025)', radius: 8 }}
                        contentStyle={{
                          borderRadius: 14,
                          border: '1px solid rgba(0,0,0,0.08)',
                          boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="income" name="Income" fill="#1F8A5B" radius={[5, 5, 0, 0]} maxBarSize={18} />
                      <Bar dataKey="expense" name="Expenses" fill="#C8373B" radius={[5, 5, 0, 0]} maxBarSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Spending Breakdown */}
            <Card className="p-5 sm:p-6 lg:col-span-5">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Top Categories
                </h2>
                <Link
                  href="/analytics"
                  className="text-[12px] font-medium text-[#0071E3] hover:underline inline-flex items-center gap-0.5"
                >
                  Reports <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {(data?.charts.categoryBreakdown || []).length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[#6E6E73]">
                  No expenses in this period.
                </div>
              ) : (
                <div className="space-y-4">
                  {data?.charts.categoryBreakdown.slice(0, 5).map((c) => (
                    <div key={c.categoryId}>
                      <div className="flex items-center justify-between text-[13px] mb-1.5">
                        <span className="font-medium text-[#1D1D1F] truncate">{c.name}</span>
                        <span className="text-[#6E6E73] tabular-nums shrink-0 ml-2">
                          <span className="font-semibold text-[#1D1D1F]">
                            {hideBalance ? '•••' : formatCurrency(c.amount, base)}
                          </span>{' '}
                          · {c.percentage}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#F2F2F7] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#1D1D1F]/80 transition-all duration-500"
                          style={{ width: `${c.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Recent Activity */}
          <section>
            <SectionHeader
              title="Recent Activity"
              action={
                <Link href="/transactions" className="text-[12px] font-medium text-[#0071E3] hover:underline">
                  See all
                </Link>
              }
            />
            <Card className="divide-y divide-black/[0.06] overflow-hidden">
              {(data?.recentTransactions || []).length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#6E6E73]">
                  No transactions yet. Tap Add to record your first entry.
                </div>
              ) : (
                data?.recentTransactions.slice(0, 6).map((tx) => (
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
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.02] active:bg-black/[0.04] transition-colors cursor-pointer"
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
                          {tx.description || tx.categoryName}
                        </div>
                        <div className="text-[12px] text-[#6E6E73] truncate">
                          {tx.accountName}
                          {tx.toAccountName ? ` → ${tx.toAccountName}` : ''} · {tx.date.slice(0, 10)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-[14px] font-semibold tabular-nums ${
                          tx.type === 'income'
                            ? 'text-[#1F8A5B]'
                            : tx.type === 'expense'
                            ? 'text-[#1D1D1F]'
                            : 'text-[#6E6E73]'
                        }`}
                      >
                        {hideBalance
                          ? '•••'
                          : `${tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}${formatCurrency(
                              tx.originalAmount,
                              tx.originalCurrency
                            )}`}
                      </div>
                      {tx.originalCurrency !== tx.baseCurrency && !hideBalance && (
                        <div className="text-[11px] text-[#AEAEB2] tabular-nums">
                          ≈ {formatCurrency(tx.convertedAmount, tx.baseCurrency)}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </Card>
          </section>
        </div>
      )}

      <TransactionModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSaved={loadData}
        accounts={accounts}
        categories={categories}
        initial={editing}
      />
    </AppShell>
  );
}
