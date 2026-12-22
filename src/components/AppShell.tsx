'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  ArrowUpDown,
  PieChart,
  BarChart3,
  Wallet,
  Settings,
  LogOut,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  Zap,
  Plus,
  Repeat,
  Users,
  Flag,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { isSessionUnlocked } from '@/lib/app-lock';
import { AppLockGate } from './AppLockGate';

const DESKTOP_NAV = [
  { href: '/dashboard', label: 'Overview', icon: Home },
  { href: '/transactions', label: 'Activity', icon: ArrowUpDown },
  { href: '/accounts', label: 'Accounts', icon: Wallet },
  { href: '/recurring', label: 'Recurring', icon: Repeat },
  { href: '/budgets', label: 'Budgets', icon: PieChart },
  { href: '/goals', label: 'Goals', icon: Flag },
  { href: '/debts', label: 'Splits', icon: Users },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
];

const DESKTOP_UTILITY = [
  { href: '/quick-add', label: 'Quick Add', icon: Zap },
  { href: '/settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/transactions', label: 'Activity', icon: ArrowUpDown },
  { href: '/quick-add', label: 'Add', icon: Plus, primary: true },
  { href: '/analytics', label: 'Reports', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function KhaataMark({ size = 28 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-[9px] bg-[#1D1D1F] flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.12)]"
    >
      <svg
        viewBox="0 0 24 24"
        style={{ width: size * 0.56, height: size * 0.56 }}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 15.5l4.5-4.5 3.5 3 6-6.5" />
      </svg>
    </div>
  );
}

export function AppShell({
  title,
  subtitle,
  action,
  hideHeader = false,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  hideHeader?: boolean;
  children: React.ReactNode;
}) {
  const { user, loading, isOnline, pendingCount, isSyncing, triggerSync, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    setLocked(!isSessionUnlocked());
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname || '/dashboard')}`);
    } else if (!loading && user && !user.onboardingCompleted && pathname !== '/onboarding') {
      router.replace('/onboarding');
    }
  }, [loading, user, pathname, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 border-2 border-[#1D1D1F] border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  const handleManualSync = async () => {
    const res = await triggerSync();
    if (res.synced > 0) toast.success(`Synced ${res.synced} pending transaction${res.synced === 1 ? '' : 's'}.`);
    else if (res.failed > 0) toast.warning(`${res.failed} transaction${res.failed === 1 ? '' : 's'} still pending.`);
    else toast.info('Everything is up to date.');
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  if (locked) {
    return <AppLockGate onUnlock={() => setLocked(false)} />;
  }

  return (
    <div className="min-h-screen flex bg-[#F5F5F7] text-[#1D1D1F]">
      {/* macOS / iPadOS Refined Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[240px] shrink-0 border-r border-black/[0.06] bg-white/75 backdrop-blur-2xl sticky top-0 h-screen">
        <div className="px-5 pt-6 pb-5 flex items-center gap-2.5">
          <KhaataMark size={30} />
          <div className="min-w-0">
            <div className="text-[15px] font-semibold tracking-[-0.02em] text-[#1D1D1F] leading-tight">
              Khaata
            </div>
            <div className="text-[11px] text-[#6E6E73] font-medium leading-tight">
              {user.baseCurrency} · Personal
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
          <div className="px-3 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#AEAEB2]">
            Workspace
          </div>
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] font-medium tracking-[-0.01em] transition-all duration-150 ${
                  active
                    ? 'bg-[#1D1D1F]/[0.07] text-[#1D1D1F] font-semibold'
                    : 'text-[#6E6E73] hover:bg-black/[0.035] hover:text-[#1D1D1F]'
                }`}
              >
                <Icon
                  className={`w-[17px] h-[17px] ${active ? 'text-[#0071E3]' : 'text-[#8E8E93]'}`}
                  strokeWidth={active ? 2.2 : 1.75}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="px-3 pb-1.5 pt-5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#AEAEB2]">
            Preferences
          </div>
          {DESKTOP_UTILITY.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] font-medium tracking-[-0.01em] transition-all duration-150 ${
                  active
                    ? 'bg-[#1D1D1F]/[0.07] text-[#1D1D1F] font-semibold'
                    : 'text-[#6E6E73] hover:bg-black/[0.035] hover:text-[#1D1D1F]'
                }`}
              >
                <Icon
                  className={`w-[17px] h-[17px] ${active ? 'text-[#0071E3]' : 'text-[#8E8E93]'}`}
                  strokeWidth={active ? 2.2 : 1.75}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-black/[0.05] space-y-2">
          <button
            onClick={handleManualSync}
            className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-[12px] font-medium bg-[#F5F5F7] hover:bg-[#ECECF0] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-[#B26A00]" />
                  <span className="text-[#B26A00]">Offline</span>
                </>
              ) : isSyncing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-[#0071E3] animate-spin" />
                  <span className="text-[#1D1D1F]">Syncing…</span>
                </>
              ) : pendingCount > 0 ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-[#B26A00]" />
                  <span className="text-[#B26A00]">{pendingCount} pending</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1F8A5B]" />
                  <span className="text-[#6E6E73]">Up to date</span>
                </>
              )}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 px-1.5 py-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#1D1D1F]/[0.08] text-[#1D1D1F] flex items-center justify-center text-[12px] font-semibold shrink-0">
                {(user.name || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-[#1D1D1F] truncate leading-tight">
                  {user.name}
                </div>
                <div className="text-[11px] text-[#6E6E73] truncate leading-tight">
                  {user.email}
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="p-1.5 rounded-[8px] text-[#8E8E93] hover:bg-[#FDF0F0] hover:text-[#C8373B] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {(!isOnline || pendingCount > 0) && (
          <div className="bg-[#FDF6E9] border-b border-[#B26A00]/15 px-4 py-2 text-[12px] text-[#B26A00] flex items-center justify-between gap-2 safe-top">
            <span className="flex items-center gap-2 font-medium">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              {!isOnline
                ? `Offline — entries save safely on device${pendingCount ? ` (${pendingCount} queued)` : ''}.`
                : `${pendingCount} offline entr${pendingCount === 1 ? 'y' : 'ies'} ready to sync.`}
            </span>
            {isOnline && (
              <button
                onClick={handleManualSync}
                className="font-semibold text-[#0071E3] hover:underline cursor-pointer shrink-0"
              >
                Sync now
              </button>
            )}
          </div>
        )}

        {!hideHeader && (
          <header className="apple-canvas-glass sticky top-0 z-20 px-5 sm:px-8 pt-6 pb-4 safe-top">
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-[28px] sm:text-[32px] font-bold tracking-[-0.03em] text-[#1D1D1F] leading-tight truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-[13px] text-[#6E6E73] mt-0.5 truncate">{subtitle}</p>
                )}
              </div>
              {action && <div className="flex items-center gap-2">{action}</div>}
            </div>
          </header>
        )}

        <main className="flex-1 px-5 sm:px-8 py-4 pb-28 lg:pb-12 max-w-5xl w-full mx-auto animate-page-enter">
          {children}
        </main>
      </div>

      {/* Floating iOS Translucent Tab Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex justify-center px-4 safe-bottom pointer-events-none">
        <nav className="pointer-events-auto apple-glass w-full max-w-[390px] border border-black/[0.08] rounded-full shadow-[0_12px_32px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.05)] px-1.5 py-1.5 grid grid-cols-5 gap-0.5">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname?.startsWith(item.href));
            if ('primary' in item && item.primary) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label="Add Expense"
                  className="flex flex-col items-center justify-center py-1 rounded-full transition-transform duration-150 active:scale-95"
                >
                  <span className="w-10 h-10 rounded-full bg-[#0071E3] text-white shadow-[0_4px_12px_rgba(0,113,227,0.32)] flex items-center justify-center">
                    <Icon className="w-5 h-5" strokeWidth={2.5} />
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-1.5 rounded-full transition-all duration-150 active:scale-95 ${
                  active ? 'bg-[#0071E3]/[0.10] text-[#0071E3]' : 'text-[#8E8E93]'
                }`}
              >
                <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.2 : 1.7} />
                <span className="text-[10px] font-medium mt-0.5 leading-none">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
