'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/client-api';
import { listPendingTransactions } from '@/lib/offline-db';
import { syncPendingTransactions } from '@/lib/sync';
import type { UserProfile } from '@/lib/types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  refreshUser: () => Promise<UserProfile | null>;
  logout: () => Promise<void>;
  triggerSync: () => Promise<{ synced: number; failed: number; remaining: number }>;
  refreshPendingCount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const refreshPendingCount = useCallback(async () => {
    const q = await listPendingTransactions();
    setPendingCount(q.length);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ success: boolean; user: UserProfile }>('/api/auth/me');
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const triggerSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const result = await syncPendingTransactions();
      setPendingCount(result.remaining);
      return result;
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' }, false);
    } catch {
      // ignore
    }
    setUser(null);
  }, []);

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    refreshUser();
    refreshPendingCount();

    const handleOnline = () => {
      setIsOnline(true);
      triggerSync();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Register Service Worker safely
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshUser, refreshPendingCount, triggerSync]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isOnline,
        pendingCount,
        isSyncing,
        refreshUser,
        logout,
        triggerSync,
        refreshPendingCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
