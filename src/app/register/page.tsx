'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/client-api';
import { disableGuestMode, enableGuestMode } from '@/lib/guest-store';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { KhaataMark } from '@/components/AppShell';
import { Button, Card, Input, Label, PasswordInput } from '@/components/ui/Primitives';

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      disableGuestMode();
      await refreshUser();
      toast.success('Welcome to Khaata.');
      router.replace('/onboarding');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create account');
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
            Create your account
          </h1>
          <p className="text-[14px] text-[#6E6E73] mt-1">
            Private, synced across all your devices.
          </p>
        </div>

        <Card className="p-6 sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="name">Full Name</Label>
              <Input
                id="name"
                required
                placeholder="Aman Vishwakarma"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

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
              <Label htmlFor="password">Password</Label>
              <PasswordInput
                id="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="Min 8 chars, include a number"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" variant="accent" size="lg" className="w-full mt-1" disabled={submitting}>
              {submitting ? 'Creating account…' : 'Create Account'}
            </Button>
          </form>

          <Button
            type="button"
            variant="secondary"
            size="md"
            className="w-full mt-3"
            onClick={handleContinueAsGuest}
          >
            Continue without account
          </Button>

          <p className="text-[13px] text-center text-[#6E6E73] mt-6">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-[#0071E3] hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
