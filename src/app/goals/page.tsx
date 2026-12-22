'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Flag, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, EmptyState, Input, Label } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { formatCurrency } from '@/lib/money';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { GoalDTO } from '@/lib/types';

export default function GoalsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [goals, setGoals] = useState<GoalDTO[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [targetDate, setTargetDate] = useState('');

  const loadGoals = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{ goals: GoalDTO[] }>('/api/goals');
      setGoals(res.goals || []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  const base = user?.baseCurrency || 'INR';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          name,
          targetAmount,
          currentAmount: currentAmount || '0',
          currency: base,
          targetDate: targetDate ? new Date(`${targetDate}T12:00:00`).toISOString() : null,
          color: '#0071E3',
        }),
      });
      toast.success('Goal created.');
      setName('');
      setTargetAmount('');
      setCurrentAmount('0');
      setShowForm(false);
      loadGoals();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create goal');
    }
  };

  const handleAddFunds = async (goal: GoalDTO) => {
    const raw = window.prompt(`Add funds to "${goal.name}" (${goal.currency}):`, '1000');
    if (!raw || Number(raw) <= 0) return;
    try {
      await apiFetch(`/api/goals/${goal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ addAmount: raw }),
      });
      toast.success(`Added ${formatCurrency(raw, goal.currency)} to ${goal.name}.`);
      loadGoals();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update');
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/goals/${id}`, { method: 'DELETE' });
    loadGoals();
  };

  return (
    <AppShell
      title="Savings Goals"
      subtitle="Target buckets for milestones and emergency funds"
      action={
        <Button variant="accent" size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus className="w-4 h-4" />
          New Goal
        </Button>
      }
    >
      {showForm && (
        <Card className="p-6 mb-5 animate-sheet-up">
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <Label>Goal Name</Label>
              <Input required placeholder="Emergency Fund, iPhone…" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Target ({base})</Label>
              <Input type="number" inputMode="decimal" step="any" min="0" required value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)} className="tabular-nums" />
            </div>
            <div>
              <Label>Already Saved</Label>
              <Input type="number" inputMode="decimal" step="any" min="0" value={currentAmount} onChange={(e) => setCurrentAmount(e.target.value)} className="tabular-nums" />
            </div>
            <div>
              <Label>Target Date</Label>
              <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button type="submit" variant="accent" size="sm">Create Goal</Button>
            </div>
          </form>
        </Card>
      )}

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Flag className="w-5 h-5" />}
            title="No savings goals yet"
            description="Create buckets like Emergency Fund or Travel with automatic monthly targets."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((g) => (
            <Card key={g.id} className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <div className="text-[15px] font-semibold text-[#1D1D1F]">{g.name}</div>
                  <div className="text-[12px] text-[#6E6E73] mt-0.5 tabular-nums">
                    {formatCurrency(g.currentAmount, g.currency)} of {formatCurrency(g.targetAmount, g.currency)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge tone={g.progress >= 100 ? 'emerald' : 'blue'}>{g.progress}%</Badge>
                  <button onClick={() => handleDelete(g.id)} className="p-1.5 rounded-[8px] text-[#8E8E93] hover:text-[#C8373B] hover:bg-[#FDF0F0] cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="h-2 rounded-full bg-[#F2F2F7] overflow-hidden mb-4">
                <div
                  className="h-full rounded-full bg-[#0071E3] transition-all duration-500"
                  style={{ width: `${Math.min(100, g.progress)}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-[#6E6E73] tabular-nums">
                  {g.suggestedMonthly
                    ? `Suggested: ${formatCurrency(g.suggestedMonthly, g.currency)}/mo`
                    : g.progress >= 100
                    ? 'Goal reached!'
                    : `${formatCurrency(g.remaining, g.currency)} to go`}
                </span>
                <Button variant="secondary" size="sm" onClick={() => handleAddFunds(g)}>
                  <Plus className="w-3.5 h-3.5" /> Add Funds
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
