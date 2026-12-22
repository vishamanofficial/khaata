'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle } from 'lucide-react';
import { apiFetch } from '@/lib/client-api';
import { Button, Card } from '@/components/ui/Primitives';

function VerifyContent() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token.');
      return;
    }
    apiFetch('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then(() => {
        setStatus('ok');
        setMessage('Your email address has been verified.');
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Verification link expired.');
      });
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] p-5">
      <Card className="w-full max-w-[380px] p-6 sm:p-7 text-center animate-page-enter">
        {status === 'ok' ? (
          <CheckCircle2 className="w-10 h-10 text-[#1F8A5B] mx-auto mb-3" />
        ) : status === 'error' ? (
          <XCircle className="w-10 h-10 text-[#C8373B] mx-auto mb-3" />
        ) : (
          <div className="w-7 h-7 border-2 border-[#1D1D1F] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        )}
        <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
          {status === 'ok' ? 'Email Verified' : status === 'error' ? 'Verification Failed' : 'Verifying…'}
        </h1>
        <p className="text-[13px] text-[#6E6E73] mt-1 mb-5">{message}</p>
        <Link href="/dashboard">
          <Button variant="accent" size="lg" className="w-full">Open Dashboard</Button>
        </Link>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <VerifyContent />
    </Suspense>
  );
}
