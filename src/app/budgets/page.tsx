'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Target, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  SegmentedControl,
  Select,
} from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { addMoney, formatCurrency, subMoney } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { BudgetDTO, CategoryDTO } from '@/lib/types';

export default function BudgetsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [budgets, setBudgets] = useState<BudgetDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [filter, setFilter] = useState<'all' | 'monthly' | 'weekly' | 'custom'>('all');
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [scope, setScope] = useState<'overall' | 'category'>('category');
  const [categoryId, setCategoryId] = useState('');
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'custom'>('monthly');
  const [amount, setAmount] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    const [bRes, cRes] = await Promise.all([
      apiFetch<{ budgets: BudgetDTO[] }>('/api/budgets'),
      apiFetch<{ categories: CategoryDTO[] }>('/api/categories?type=expense'),
    ]);
    setBudgets(bRes.budgets || []);
    setCategories(cRes.categories || []);
    if (!categoryId && cRes.categories?.[0]) setCategoryId(cRes.categories[0].id);
  }, [user, categoryId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const base = user?.baseCurrency || 'INR';

  const summary = useMemo(() => {
    let planned = '0.00';
    let spent = '0.00';
    for (const b of budgets) {
      planned = addMoney(planned, b.limit, base);
      spent = addMoney(spent, b.spent, base);
    }
    return {
      planned,
      spent,
      available: subMoney(planned, spent, base),
    };
  }, [budgets, base]);

  const visible = budgets.filter((b) => filter === 'all' || b.period === filter);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({
          name,
          scope,
          categoryId: scope === 'category' ? categoryId : null,
          period,
          amount,
          currency: base,
          startDate: period === 'custom' ? startDate : null,
          endDate: period === 'custom' ? endDate : null,
        }),
      });
      toast.success('Budget created.');
      setName('');
      setAmount('');
      setShowForm(false);
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create budget');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this budget? Historical transactions stay intact.')) return;
    try {
      await apiFetch(`/api/budgets/${id}`, { method: 'DELETE' });
      toast.success('Budget deleted.');
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  return (
    <AppShell
      title="Budgets"
      subtitle={`Spending limits in ${base}`}
      action={
        <Button variant="accent" size="sm" onClick={() => setShowForm((s) => !s)}>
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          New Budget
        </Button>
      }
    >
      {/* Summary Strip */}
      <Card className="p-5 sm:p-6 mb-5">
        <div className="grid grid-cols-3 divide-x divide-black/[0.06] text-center sm:text-left">
          <div className="pr-3 sm:pr-6">
            <div className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#6E6E73]">
              Planned
            </div>
            <div className="text-[18px] sm:text-[22px] font-bold tracking-[-0.025em] text-[#1D1D1F] tabular-nums mt-1 truncate">
              {formatCurrency(summary.planned, base)}
            </div>
          </div>
          <div className="px-3 sm:px-6">
            <div className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#6E6E73]">
              Spent
            </div>
            <div className="text-[18px] sm:text-[22px] font-bold tracking-[-0.025em] text-[#C8373B] tabular-nums mt-1 truncate">
              {formatCurrency(summary.spent, base)}
            </div>
          </div>
          <div className="pl-3 sm:pl-6">
            <div className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#6E6E73]">
              Available
            </div>
            <div className="text-[18px] sm:text-[22px] font-bold tracking-[-0.025em] text-[#1F8A5B] tabular-nums mt-1 truncate">
              {formatCurrency(summary.available, base)}
            </div>
          </div>
        </div>
      </Card>

      <div className="mb-5">
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
      </div>

      {showForm && (
        <Card className="p-6 mb-6 animate-sheet-up">
          <h2 className="text-[16px] font-semibold text-[#1D1D1F] mb-4">Create Budget</h2>
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label>Name</Label>
              <Input required placeholder="e.g. Dining Out" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Scope</Label>
              <Select value={scope} onChange={(e) => setScope(e.target.value as 'overall' | 'category')}>
                <option value="overall">Overall spending</option>
                <option value="category">Specific category</option>
              </Select>
            </div>
            {scope === 'category' && (
              <div>
                <Label>Category</Label>
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div>
              <Label>Period</Label>
              <Select value={period} onChange={(e) => setPeriod(e.target.value as 'weekly' | 'monthly' | 'custom')}>
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom</option>
              </Select>
            </div>
            <div>
              <Label>Limit ({base})</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="tabular-nums"
              />
            </div>
            {period === 'custom' && (
              <>
                <div>
                  <Label>Start</Label>
                  <Input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <Label>End</Label>
                  <Input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </>
            )}
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent" size="sm">
                Save Budget
              </Button>
            </div>
          </form>
        </Card>
      )}

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Target className="w-5 h-5" />}
            title="No budgets yet"
            description="Set monthly or category limits to stay effortlessly on track."
            action={
              <Button variant="accent" size="sm" onClick={() => setShowForm(true)}>
                <Plus className="w-4 h-4" />
                Create Budget
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visible.map((b) => (
            <Card key={b.id} className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold tracking-[-0.015em] text-[#1D1D1F] truncate">
                    {b.name}
                  </div>
                  <div className="text-[12px] text-[#6E6E73] capitalize mt-0.5">
                    {b.period} · {b.scope === 'overall' ? 'All expenses' : b.categoryName}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Badge tone={b.isOverBudget ? 'rose' : b.utilization >= 80 ? 'amber' : 'emerald'}>
                    {b.isOverBudget ? (
                      <>
                        <AlertTriangle className="w-3 h-3" /> Over
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3 h-3" /> {b.utilization}%
                      </>
                    )}
                  </Badge>
                  <button
                    onClick={() => handleDelete(b.id)}
                    className="p-1.5 rounded-[8px] text-[#8E8E93] hover:text-[#C8373B] hover:bg-[#FDF0F0] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="h-2 w-full rounded-full bg-[#F2F2F7] overflow-hidden relative">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    b.isOverBudget
                      ? 'bg-[#C8373B]'
                      : b.paceStatus === 'fast'
                      ? 'bg-[#B26A00]'
                      : 'bg-[#1F8A5B]'
                  }`}
                  style={{ width: `${Math.min(100, b.utilization)}%` }}
                />
                {typeof b.pacePct === 'number' && (
                  <div
                    title={`Period elapsed: ${b.pacePct}%`}
                    className="absolute top-0 bottom-0 w-0.5 bg-[#1D1D1F]/40"
                    style={{ left: `${Math.min(99, b.pacePct)}%` }}
                  />
                )}
              </div>
              <div className="mt-1.5 mb-3 text-[11px] text-[#6E6E73]">
                {b.isOverBudget
                  ? 'Over budget for this period'
                  : b.paceStatus === 'fast'
                  ? `Running fast — ${b.pacePct}% of period elapsed`
                  : typeof b.pacePct === 'number'
                  ? `On track — ${b.pacePct}% of period elapsed`
                  : ''}
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-[14px] bg-[#F5F5F7] p-3 text-center">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[#8E8E93]">
                    Limit
                  </div>
                  <div className="text-[13px] font-semibold text-[#1D1D1F] tabular-nums mt-0.5 truncate">
                    {formatCurrency(b.limit, b.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[#8E8E93]">
                    Spent
                  </div>
                  <div className="text-[13px] font-semibold text-[#C8373B] tabular-nums mt-0.5 truncate">
                    {formatCurrency(b.spent, b.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[#8E8E93]">
                    Left
                  </div>
                  <div className="text-[13px] font-semibold text-[#1F8A5B] tabular-nums mt-0.5 truncate">
                    {formatCurrency(b.remaining, b.currency)}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
