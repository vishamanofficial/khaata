'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Smartphone, Shield, Trash2, Plus, Lock, Download, Upload, Repeat, Users, Flag, PieChart, ChevronRight } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Label, PasswordInput, SectionHeader, Select } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/client-api';
import { disableAppLock, isAppLockEnabled, setAppLockPin } from '@/lib/app-lock';
import { SUPPORTED_CURRENCIES } from '@/lib/money';
import { COMMON_TIMEZONES, DATE_FORMATS } from '@/lib/defaults';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { CategoryDTO } from '@/lib/types';

interface SessionItem {
  id: string;
  deviceName: string;
  ipAddress: string;
  lastUsedAt: string;
  isCurrent: boolean;
}

export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [name, setName] = useState('');
  const [baseCurrency, setBaseCurrency] = useState('INR');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [dateFormat, setDateFormat] = useState<'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'>('DD/MM/YYYY');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catColor, setCatColor] = useState('#1D1D1F');

  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [origin, setOrigin] = useState('');
  const [pinEnabled, setPinEnabled] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [hasLocalData, setHasLocalData] = useState(false);

  const loadExtra = useCallback(async () => {
    try {
      const [catRes, sessRes] = await Promise.all([
        apiFetch<{ categories: CategoryDTO[] }>('/api/categories?includeArchived=true'),
        apiFetch<{ sessions: SessionItem[] }>('/api/auth/sessions'),
      ]);
      setCategories(catRes.categories || []);
      setSessions(sessRes.sessions || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    setPinEnabled(isAppLockEnabled());
    setHasLocalData(Boolean(window.localStorage.getItem('khaata_guest_v1')));
    if (user) {
      setName(user.name);
      setBaseCurrency(user.baseCurrency);
      setTimezone(user.timezone);
      setDateFormat(user.dateFormat);
      loadExtra();
    }
  }, [user, loadExtra]);

  const handleEnablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      toast.error('Enter a 4-digit numeric passcode.');
      return;
    }
    await setAppLockPin(newPin);
    setPinEnabled(true);
    setNewPin('');
    toast.success('4-digit App Lock enabled.');
  };

  const handleDisablePin = () => {
    disableAppLock();
    setPinEnabled(false);
    toast.info('App Lock disabled.');
  };

  const handleRestoreJson = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (user?.id === 'local-guest') {
        window.localStorage.setItem('khaata_guest_v1', JSON.stringify(parsed));
        toast.success('Local backup restored.');
        window.location.reload();
        return;
      }
      const res = await apiFetch<{ imported: { accounts: number; transactions: number } }>('/api/backup', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      toast.success(`Imported ${res.imported.accounts} accounts & ${res.imported.transactions} transactions.`);
    } catch {
      toast.error('Invalid backup JSON file.');
    }
  };

  const handleMigrateLocalToCloud = async () => {
    try {
      const raw = window.localStorage.getItem('khaata_guest_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const res = await apiFetch<{ imported: { accounts: number; transactions: number } }>('/api/backup', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      toast.success(`Migrated ${res.imported.accounts} accounts & ${res.imported.transactions} transactions to cloud.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Migration failed');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ name, baseCurrency, timezone, dateFormat }),
      });
      await refreshUser();
      toast.success('Preferences saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password updated. Other devices signed out.');
      loadExtra();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Password update failed');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: catName, type: catType, color: catColor }),
      });
      setCatName('');
      toast.success('Category added.');
      loadExtra();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add category');
    }
  };

  const toggleCategoryArchive = async (cat: CategoryDTO) => {
    await apiFetch(`/api/categories/${cat.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isArchived: !cat.isArchived }),
    });
    loadExtra();
  };

  const revokeSession = async (id: string) => {
    await apiFetch(`/api/auth/sessions?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast.success('Session revoked.');
    loadExtra();
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Permanently delete your account and ALL financial data? This cannot be undone.')) return;
    await apiFetch('/api/auth/me', { method: 'DELETE' });
    await logout();
    router.replace('/register');
  };

  return (
    <AppShell title="Settings" subtitle="Account, preferences, security, and iPhone setup">
      <div className="space-y-7 max-w-2xl">
        {/* Quick Navigation to Tools (great on mobile) */}
        <section>
          <SectionHeader title="Tools & Planning" />
          <Card className="divide-y divide-black/[0.06] overflow-hidden">
            {[
              { href: '/recurring', label: 'Recurring & Subscriptions', icon: Repeat },
              { href: '/budgets', label: 'Budgets', icon: PieChart },
              { href: '/goals', label: 'Savings Goals', icon: Flag },
              { href: '/debts', label: 'Splits & Debts', icon: Users },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between px-5 py-3.5 hover:bg-black/[0.02] transition-colors"
                >
                  <span className="flex items-center gap-3 text-[14px] font-medium text-[#1D1D1F]">
                    <Icon className="w-4 h-4 text-[#0071E3]" />
                    {item.label}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#AEAEB2]" />
                </Link>
              );
            })}
          </Card>
        </section>

        {/* Backup, Restore & Local → Cloud Migration */}
        <section>
          <SectionHeader title="Backup & Migration" />
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap gap-2.5">
              {user?.id !== 'local-guest' ? (
                <a href="/api/backup" download>
                  <Button variant="secondary" size="sm">
                    <Download className="w-3.5 h-3.5" />
                    Export JSON Backup
                  </Button>
                </a>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const raw = window.localStorage.getItem('khaata_guest_v1') || '{}';
                    const blob = new Blob([raw], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `khaata-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON Backup
                </Button>
              )}

              <label className="inline-flex items-center gap-2 px-3.5 py-1.5 text-[13px] rounded-full bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] border border-black/10 font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Restore Backup
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => handleRestoreJson(e.target.files?.[0] || null)}
                />
              </label>

              {user?.id !== 'local-guest' && hasLocalData && (
                <Button variant="accent" size="sm" onClick={handleMigrateLocalToCloud}>
                  Import Local Data to Cloud
                </Button>
              )}
            </div>
            <p className="text-[12px] text-[#6E6E73]">
              Keep an offline copy of your accounts, categories, transactions, and budgets anytime.
            </p>
          </Card>
        </section>

        {/* Privacy / 4-Digit App Lock */}
        <section>
          <SectionHeader title="Privacy & App Lock" />
          <Card className="p-5 sm:p-6">
            {pinEnabled ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[14px] font-medium text-[#1D1D1F]">
                  <Lock className="w-4 h-4 text-[#1F8A5B]" />
                  4-digit passcode lock is active
                </div>
                <Button variant="danger" size="sm" onClick={handleDisablePin}>
                  Disable Lock
                </Button>
              </div>
            ) : (
              <form onSubmit={handleEnablePin} className="flex flex-wrap items-center gap-2.5">
                <Input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="Set 4-digit PIN"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-40 tabular-nums tracking-widest text-center"
                />
                <Button type="submit" variant="secondary" size="md">
                  <Lock className="w-3.5 h-3.5" />
                  Enable App Lock
                </Button>
              </form>
            )}
          </Card>
        </section>

        {/* Profile */}
        <section>
          <SectionHeader title="Profile & Currency" />
          <Card className="p-5 sm:p-6">
            <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Name</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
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
                <Label>Timezone</Label>
                <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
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
              <div className="sm:col-span-2 flex justify-end pt-1">
                <Button type="submit" variant="accent" size="sm">Save Changes</Button>
              </div>
            </form>
          </Card>
        </section>

        {/* Categories */}
        <section>
          <SectionHeader title="Categories" />
          <Card className="p-5 sm:p-6">
            <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2.5 mb-4">
              <Input
                required
                placeholder="Add custom category"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="flex-1 min-w-[160px]"
              />
              <Select
                value={catType}
                onChange={(e) => setCatType(e.target.value as 'expense' | 'income')}
                className="w-28"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </Select>
              <input
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="h-[42px] w-11 rounded-[12px] border border-black/10 p-1 bg-white cursor-pointer"
              />
              <Button type="submit" variant="secondary" size="md">
                <Plus className="w-4 h-4" />
                Add
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => toggleCategoryArchive(c)}
                  title="Click to archive or restore"
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                    c.isArchived
                      ? 'bg-[#F2F2F7] text-[#AEAEB2] line-through'
                      : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.name}
                  <span className="text-[10px] text-[#8E8E93]">{c.type[0].toUpperCase()}</span>
                </button>
              ))}
            </div>
          </Card>
        </section>

        {/* iPhone App & Back Tap */}
        <section>
          <SectionHeader title="Install & iPhone Quick Add" />
          <Card className="p-5 sm:p-6 space-y-3 text-[13px] text-[#6E6E73] leading-relaxed">
            <div className="flex items-center gap-2 text-[#1D1D1F] font-semibold">
              <Smartphone className="w-4 h-4 text-[#0071E3]" />
              Add Khaata to Home Screen
            </div>
            <p>
              <strong className="text-[#1D1D1F]">iPhone:</strong> Open in Safari → Share → <strong>Add to Home Screen</strong>.
            </p>
            <p>
              <strong className="text-[#1D1D1F]">Android:</strong> Open in Chrome → menu → <strong>Install app</strong>.
            </p>
            <div className="rounded-[14px] bg-[#F5F5F7] p-4 space-y-2 mt-2">
              <div className="text-[13px] font-semibold text-[#1D1D1F]">Back Tap Shortcut</div>
              <p className="text-[12px]">
                Create a Shortcut with action <strong>Open URLs</strong> pointing to:
              </p>
              <code className="block bg-white border border-black/[0.06] rounded-[10px] px-3 py-2 text-[12px] font-mono text-[#1D1D1F] select-all">
                {origin}/quick-add
              </code>
              <p className="text-[12px]">
                Assign it via <strong>Settings → Accessibility → Touch → Back Tap → Double Tap</strong>.
              </p>
            </div>
          </Card>
        </section>

        {/* Security & Devices */}
        {user?.id !== 'local-guest' ? (
          <section>
            <SectionHeader title="Security & Active Devices" />
            <Card className="p-5 sm:p-6 space-y-6">
              <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Current Password</Label>
                  <PasswordInput required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                </div>
                <div>
                  <Label>New Password</Label>
                  <PasswordInput required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" variant="secondary" size="sm">
                    <Shield className="w-3.5 h-3.5" />
                    Update Password
                  </Button>
                </div>
              </form>

              <div className="border-t border-black/[0.06] pt-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[13px] font-semibold text-[#1D1D1F]">Signed-in Devices</span>
                  {sessions.length > 1 && (
                    <button
                      onClick={() => revokeSession('all')}
                      className="text-[12px] font-medium text-[#C8373B] hover:underline cursor-pointer"
                    >
                      Sign out others
                    </button>
                  )}
                </div>
                <div className="divide-y divide-black/[0.06] rounded-[14px] bg-[#F5F5F7] overflow-hidden">
                  {sessions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between px-4 py-3 text-[13px]">
                      <div>
                        <span className="font-semibold text-[#1D1D1F]">{s.deviceName}</span>{' '}
                        {s.isCurrent && <Badge tone="emerald">Current</Badge>}
                        <div className="text-[11px] text-[#6E6E73] mt-0.5">
                          Last active {new Date(s.lastUsedAt).toLocaleString()}
                        </div>
                      </div>
                      {!s.isCurrent && (
                        <button
                          onClick={() => revokeSession(s.id)}
                          className="text-[12px] font-medium text-[#C8373B] hover:underline cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </section>
        ) : (
          <section>
            <SectionHeader title="Local Device Storage" />
            <Card className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[14px] font-semibold text-[#1D1D1F]">No account connected</div>
                <p className="text-[12px] text-[#6E6E73] mt-0.5">
                  All your data is stored persistently in this browser and never expires automatically.
                </p>
              </div>
              <Button variant="accent" size="sm" onClick={() => router.push('/register')}>
                Create Account
              </Button>
            </Card>
          </section>
        )}

        {/* Danger Zone */}
        <section>
          <SectionHeader title="Account" />
          <Card className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[14px] font-semibold text-[#1D1D1F]">Delete Account</div>
              <p className="text-[12px] text-[#6E6E73] mt-0.5">
                Permanently remove your profile, accounts, budgets, and transactions.
              </p>
            </div>
            <Button variant="danger" size="sm" onClick={handleDeleteAccount}>
              <Trash2 className="w-3.5 h-3.5" />
              Delete Account
            </Button>
          </Card>
        </section>
      </div>
    </AppShell>
  );
}
