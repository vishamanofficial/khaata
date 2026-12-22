'use client';

import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ArrowDownLeft, ArrowUpRight, PieChart as PieIcon } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card, EmptyState, SegmentedControl } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { formatCurrency } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import type { DashboardAnalyticsDTO } from '@/lib/types';

export default function AnalyticsPage() {
  const { user } = useAuth();
  const [preset, setPreset] = useState<'week' | 'month' | '3months' | 'year'>('month');
  const [tab, setTab] = useState<'overview' | 'trends' | 'categories'>('overview');
  const [data, setData] = useState<DashboardAnalyticsDTO | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<DashboardAnalyticsDTO>(`/api/analytics?preset=${preset}`)
      .then(setData)
      .catch(() => {});
  }, [user, preset]);

  const base = data?.baseCurrency || user?.baseCurrency || 'INR';

  return (
    <AppShell title="Analytics" subtitle={`Currency-consistent reports in ${base}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'trends', label: 'Trends' },
            { value: 'categories', label: 'Categories' },
          ]}
        />

        <SegmentedControl
          value={preset}
          onChange={setPreset}
          options={[
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
            { value: '3months', label: '3M' },
            { value: 'year', label: 'Year' },
          ]}
        />
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          {/* Calm Narrative Card */}
          <Card className="p-6">
            <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
              Net Savings
            </div>
            <div className="text-[28px] sm:text-[32px] font-bold tracking-[-0.03em] text-[#1D1D1F] tabular-nums mt-1">
              You kept {formatCurrency(data?.summary.netSavings || '0', base)}.
            </div>
            <p className="text-[13px] text-[#6E6E73] mt-1">
              Savings rate of <strong className="text-[#1D1D1F] tabular-nums">{data?.summary.savingsRate ?? 0}%</strong> across non-transfer activity converted to {base}.
            </p>
          </Card>

          {/* Matte Net Worth Card */}
          <section className="wallet-hero rounded-[24px] p-6 text-white">
            <div className="text-[12px] font-medium text-white/60">Net Worth</div>
            <div className="text-[36px] font-bold tracking-[-0.035em] tabular-nums mt-1">
              {formatCurrency(data?.summary.totalBalance || '0', base)}
            </div>
            <div className="text-[12px] text-white/50 mt-1">
              All active accounts today · converted to {base}
            </div>
          </section>

          <div className="grid grid-cols-2 gap-4">
            <Card className="p-5">
              <div className="w-10 h-10 rounded-full bg-[#EBF7F1] text-[#1F8A5B] flex items-center justify-center mb-3">
                <ArrowDownLeft className="w-5 h-5" />
              </div>
              <div className="text-[12px] font-medium text-[#6E6E73]">Total Income</div>
              <div className="text-[20px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#1D1D1F] tabular-nums mt-1 truncate">
                {formatCurrency(data?.summary.totalIncome || '0', base)}
              </div>
            </Card>
            <Card className="p-5">
              <div className="w-10 h-10 rounded-full bg-[#FDF0F0] text-[#C8373B] flex items-center justify-center mb-3">
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div className="text-[12px] font-medium text-[#6E6E73]">Total Expense</div>
              <div className="text-[20px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#1D1D1F] tabular-nums mt-1 truncate">
                {formatCurrency(data?.summary.totalExpenses || '0', base)}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'trends' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-6">
            <h2 className="text-[16px] font-semibold text-[#1D1D1F] mb-5">Income vs Expenses</h2>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.charts.monthlyHistory || []} barGap={4}>
                  <CartesianGrid strokeDasharray="2 4" stroke="rgba(0,0,0,0.05)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#8E8E93' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#8E8E93' }} axisLine={false} tickLine={false} width={52} />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,0,0,0.025)' }}
                    contentStyle={{ borderRadius: 14, border: '1px solid rgba(0,0,0,0.08)', fontSize: 12 }}
                  />
                  <Bar dataKey="income" name="Income" fill="#1F8A5B" radius={[5, 5, 0, 0]} maxBarSize={20} />
                  <Bar dataKey="expense" name="Expenses" fill="#C8373B" radius={[5, 5, 0, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-[16px] font-semibold text-[#1D1D1F] mb-5">Monthly Net Savings</h2>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data?.charts.monthlyHistory || []}>
                  <CartesianGrid strokeDasharray="2 4" stroke="rgba(0,0,0,0.05)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#8E8E93' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#8E8E93' }} axisLine={false} tickLine={false} width={52} />
                  <Tooltip contentStyle={{ borderRadius: 14, border: '1px solid rgba(0,0,0,0.08)', fontSize: 12 }} />
                  <Line type="monotone" dataKey="savings" name="Savings" stroke="#0071E3" strokeWidth={2.5} dot={{ r: 3.5, fill: '#0071E3' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {tab === 'categories' && (
        <Card className="p-6">
          <h2 className="text-[16px] font-semibold text-[#1D1D1F] mb-5">Spending Breakdown</h2>
          {(data?.charts.categoryBreakdown || []).length === 0 ? (
            <EmptyState
              icon={<PieIcon className="w-5 h-5" />}
              title="No expenses in this period"
              description="Record expenses to see category distribution."
            />
          ) : (
            <div className="space-y-4">
              {data?.charts.categoryBreakdown.map((c) => (
                <div key={c.categoryId}>
                  <div className="flex items-center justify-between text-[13px] mb-1.5">
                    <span className="font-medium text-[#1D1D1F]">{c.name}</span>
                    <span className="text-[#6E6E73] tabular-nums">
                      <span className="font-semibold text-[#1D1D1F]">
                        {formatCurrency(c.amount, base)}
                      </span>{' '}
                      · {c.percentage}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F2F2F7] overflow-hidden">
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
      )}
    </AppShell>
  );
}
