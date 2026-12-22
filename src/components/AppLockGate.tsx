'use client';

import React, { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { verifyAppLockPin } from '@/lib/app-lock';

export function AppLockGate({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const handleDigit = async (d: string) => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError(false);

    if (next.length === 4) {
      const ok = await verifyAppLockPin(next);
      if (ok) {
        onUnlock();
      } else {
        setError(true);
        setTimeout(() => setPin(''), 300);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-[#F5F5F7] flex flex-col items-center justify-center p-6 animate-fade-in">
      <div className="w-12 h-12 rounded-[16px] bg-[#1D1D1F] text-white flex items-center justify-center mb-4">
        <Lock className="w-5 h-5" />
      </div>
      <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[#1D1D1F]">Enter Passcode</h1>
      <p className="text-[13px] text-[#6E6E73] mt-1">
        {error ? 'Incorrect passcode. Try again.' : 'Unlock Khaata to view your finances'}
      </p>

      <div className="flex items-center gap-4 my-7">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
              i < pin.length
                ? error
                  ? 'bg-[#C8373B] scale-110'
                  : 'bg-[#1D1D1F] scale-110'
                : 'border-2 border-black/20'
            }`}
          />
        ))}
      </div>

      <div className="grid grid-cols-3 gap-4 max-w-[260px] w-full">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handleDigit(d)}
            className="h-16 rounded-full bg-white border border-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.04)] text-[24px] font-semibold text-[#1D1D1F] active:scale-95 transition cursor-pointer"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          type="button"
          onClick={() => handleDigit('0')}
          className="h-16 rounded-full bg-white border border-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.04)] text-[24px] font-semibold text-[#1D1D1F] active:scale-95 transition cursor-pointer"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => setPin((p) => p.slice(0, -1))}
          aria-label="Backspace"
          className="h-16 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] active:scale-95 transition cursor-pointer"
        >
          <Delete className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
