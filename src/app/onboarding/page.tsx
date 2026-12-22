'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/client-api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { KhaataMark } from '@/components/AppShell';
import { SUPPORTED_CURRENCIES } from '@/lib/money';
import { ACCOUNT_TYPES, COMMON_TIMEZONES, DATE_FORMATS } from '@/lib/defaults';
import { Button, Card, Input, Label, Select } from '@/components/ui/Primitives';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const toast = useToast();

  const [name, setName] = useState('');
  const [baseCurrency, setBaseCurrency] = useState('INR');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [dateFormat, setDateFormat] = useState<'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'>('DD/MM/YYYY');
  const [addAccount, setAddAccount] = useState(true);
  const [accName, setAccName] = useState('Main Bank Account');
  const [accType, setAccType] = useState<(typeof ACCOUNT_TYPES)[number]['value']>('bank');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    } else if (user) {
      setName(user.name || '');
      setBaseCurrency(user.baseCurrency || 'INR');
      setTimezone(user.timezone || 'Asia/Kolkata');
      setDateFormat(user.dateFormat || 'DD/MM/YYYY');
    }
  }, [loading, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          name,
          baseCurrency,
          timezone,
          dateFormat,
          initialAccount:
            addAccount && accName.trim()
              ? {
                  name: accName.trim(),
                  type: accType,
                  currency: baseCurrency,
                  openingBalance: openingBalance || '0',
                  color: '#1D1D1F',
                }
              : null,
        }),
      });
      await refreshUser();
      toast.success('Workspace ready.');
      router.replace('/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to complete setup');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] p-5">
      <Card className="w-full max-w-[480px] p-6 sm:p-8 animate-page-enter">
        <div className="flex flex-col items-start mb-6">
          <KhaataMark size={40} />
          <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[#1D1D1F] mt-4">
            Welcome to Khaata
          </h1>
          <p className="text-[13px] text-[#6E6E73] mt-1">
            Personalize your workspace. You can adjust everything anytime in Settings.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Your Name</Label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <Label>Base Currency</Label>
              <Select value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value)}>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Date Format</Label>
              <Select
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value as 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD')}
              >
                {DATE_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <Label>Timezone</Label>
            <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </div>

          <div className="rounded-[16px] bg-[#F5F5F7] p-4 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[13px] font-semibold text-[#1D1D1F]">
                Create my first account
              </span>
              <input
                type="checkbox"
                checked={addAccount}
                onChange={(e) => setAddAccount(e.target.checked)}
                className="w-4 h-4 accent-[#0071E3]"
              />
            </label>

            {addAccount && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="sm:col-span-2">
                  <Label>Account Name</Label>
                  <Input
                    placeholder="e.g. HDFC Bank"
                    value={accName}
                    onChange={(e) => setAccName(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Type</Label>
                  <Select
                    value={accType}
                    onChange={(e) => setAccType(e.target.value as (typeof ACCOUNT_TYPES)[number]['value'])}
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Opening Balance ({baseCurrency})</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          <Button type="submit" variant="accent" size="lg" className="w-full" disabled={saving}>
            {saving ? 'Setting up…' : 'Get Started'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
