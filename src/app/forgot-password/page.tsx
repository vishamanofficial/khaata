'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/client-api';
import { Button, Card, Input, Label } from '@/components/ui/Primitives';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setDone(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] p-5">
      <Card className="w-full max-w-[380px] p-6 sm:p-7 animate-page-enter">
        <h1 className="text-[22px] font-bold tracking-[-0.025em] text-[#1D1D1F]">Reset password</h1>
        <p className="text-[13px] text-[#6E6E73] mt-1 mb-5">
          Enter your email and we&apos;ll send a secure reset link.
        </p>

        {done ? (
          <div className="rounded-[14px] bg-[#EBF7F1] border border-[#1F8A5B]/15 p-4 text-[13px] text-[#1F8A5B] leading-relaxed">
            If an account matches <strong>{email}</strong>, a password reset link has been sent.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button type="submit" variant="accent" size="lg" className="w-full" disabled={submitting}>
              {submitting ? 'Sending…' : 'Send Reset Link'}
            </Button>
          </form>
        )}

        <p className="text-[13px] text-center text-[#6E6E73] mt-5">
          <Link href="/login" className="font-semibold text-[#0071E3] hover:underline">
            Back to sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
