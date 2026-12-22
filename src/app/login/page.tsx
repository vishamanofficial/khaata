'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/client-api';
import { disableGuestMode, enableGuestMode } from '@/lib/guest-store';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { KhaataMark } from '@/components/AppShell';
import { Button, Card, Input, Label, PasswordInput } from '@/components/ui/Primitives';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      disableGuestMode();
      const user = await refreshUser();
      const next = params.get('next');
      if (user && !user.onboardingCompleted) {
        router.replace('/onboarding');
      } else {
        router.replace(next && next.startsWith('/') ? next : '/dashboard');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueAsGuest = async () => {
    enableGuestMode();
    await refreshUser();
    toast.info('Using local device storage. Data stays until you delete it.');
    router.replace('/dashboard');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] p-5">
      <div className="w-full max-w-[380px] animate-page-enter">
        <div className="flex flex-col items-center text-center mb-7">
          <KhaataMark size={48} />
          <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[#1D1D1F] mt-4">
            Sign in to Khaata
          </h1>
          <p className="text-[14px] text-[#6E6E73] mt-1">
            Personal finance, beautifully simplified.
          </p>
        </div>

        <Card className="p-6 sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label htmlFor="password" className="mb-0">Password</Label>
                <Link href="/forgot-password" className="text-[12px] font-medium text-[#0071E3] hover:underline">
                  Forgot?
                </Link>
              </div>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" variant="accent" size="lg" className="w-full mt-1" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Continue'}
            </Button>
          </form>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-black/[0.06]" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase tracking-[0.06em]">
              <span className="bg-white px-2.5 text-[#AEAEB2]">or</span>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={handleContinueAsGuest}
          >
            Continue without account
          </Button>
          <p className="text-[11px] text-center text-[#8E8E93] mt-2.5">
            Saves locally in your browser · Never expires automatically
          </p>

          <p className="text-[13px] text-center text-[#6E6E73] mt-6">
            New to Khaata?{' '}
            <Link href="/register" className="font-semibold text-[#0071E3] hover:underline">
              Create account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F5F7]" />}>
      <LoginForm />
    </Suspense>
  );
}
