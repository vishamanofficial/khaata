'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/client-api';
import { useToast } from '@/context/ToastContext';
import { Button, Card, Label, PasswordInput } from '@/components/ui/Primitives';

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const token = params.get('token') || '';

  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      toast.success('Password updated. Please sign in.');
      router.replace('/login');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] p-5">
      <Card className="w-full max-w-[380px] p-6 sm:p-7 animate-page-enter">
        <h1 className="text-[22px] font-bold tracking-[-0.025em] text-[#1D1D1F]">New password</h1>
        <p className="text-[13px] text-[#6E6E73] mt-1 mb-5">
          Must be at least 8 characters and include a number.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>New Password</Label>
            <PasswordInput
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" variant="accent" size="lg" className="w-full" disabled={submitting || !token}>
            {submitting ? 'Updating…' : 'Update Password'}
          </Button>
        </form>
        <p className="text-[13px] text-center text-[#6E6E73] mt-5">
          <Link href="/login" className="font-semibold text-[#0071E3] hover:underline">
            Back to sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <ResetForm />
    </Suspense>
  );
}
