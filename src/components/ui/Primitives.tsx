'use client';

import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'emerald' | 'accent';
  size?: 'sm' | 'md' | 'lg';
}) {
  const styles = {
    primary:
      'bg-[#1D1D1F] text-white hover:bg-[#323236] border border-transparent shadow-[0_1px_2px_rgba(0,0,0,0.12)]',
    accent:
      'bg-[#0071E3] text-white hover:bg-[#0062C4] border border-transparent shadow-[0_1px_2px_rgba(0,113,227,0.22)]',
    emerald:
      'bg-[#1F8A5B] text-white hover:bg-[#19744C] border border-transparent shadow-[0_1px_2px_rgba(31,138,91,0.20)]',
    secondary:
      'bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] border border-black/10 shadow-[0_1px_2px_rgba(0,0,0,0.03)]',
    danger:
      'bg-[#FDF0F0] text-[#C8373B] hover:bg-[#FCE2E2] border border-[#C8373B]/15',
    ghost:
      'bg-transparent text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F] border border-transparent',
  }[variant];

  const sizes = {
    sm: 'px-3.5 py-1.5 text-[13px] rounded-full',
    md: 'px-4 py-2.5 text-[14px] rounded-[12px]',
    lg: 'px-5 py-3 text-[15px] rounded-[14px]',
  }[size];

  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 font-medium tracking-[-0.01em] transition-all duration-150 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer select-none ${styles} ${sizes} ${className}`}
    />
  );
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`apple-surface rounded-[20px] transition-shadow duration-200 ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-1 mb-2.5">
      <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
        {title}
      </h2>
      {action}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center p-[3px] rounded-[12px] bg-[#767680]/[0.10] ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`flex-1 px-3 py-1.5 rounded-[9px] text-[12px] font-semibold tracking-[-0.01em] whitespace-nowrap transition-all duration-200 cursor-pointer ${
              active
                ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.04)]'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function Label({
  className = '',
  children,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      {...props}
      className={`block text-[12px] font-medium text-[#6E6E73] mb-1.5 ${className}`}
    >
      {children}
    </label>
  );
}

export function Input({
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-[12px] border border-black/[0.08] bg-[#F5F5F7]/70 px-3.5 py-2.5 text-[14px] text-[#1D1D1F] placeholder:text-[#AEAEB2] focus:bg-white focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15 transition-all duration-150 ${className}`}
    />
  );
}

export function PasswordInput({
  className = '',
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`pr-10 ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#8E8E93] hover:text-[#1D1D1F] transition-colors cursor-pointer"
      >
        {visible ? <EyeOff className="w-[17px] h-[17px]" /> : <Eye className="w-[17px] h-[17px]" />}
      </button>
    </div>
  );
}

export function Select({
  className = '',
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`w-full rounded-[12px] border border-black/[0.08] bg-[#F5F5F7]/70 px-3.5 py-2.5 text-[14px] text-[#1D1D1F] focus:bg-white focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15 transition-all duration-150 ${className}`}
    >
      {children}
    </select>
  );
}

export function Textarea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-[12px] border border-black/[0.08] bg-[#F5F5F7]/70 px-3.5 py-2.5 text-[14px] text-[#1D1D1F] placeholder:text-[#AEAEB2] focus:bg-white focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15 transition-all duration-150 ${className}`}
    />
  );
}

export function Badge({
  tone = 'slate',
  children,
  className = '',
}: {
  tone?: 'slate' | 'emerald' | 'rose' | 'amber' | 'blue';
  children: React.ReactNode;
  className?: string;
}) {
  const map = {
    slate: 'bg-[#F2F2F7] text-[#4B5563]',
    emerald: 'bg-[#EBF7F1] text-[#1F8A5B]',
    rose: 'bg-[#FDF0F0] text-[#C8373B]',
    amber: 'bg-[#FDF6E9] text-[#B26A00]',
    blue: 'bg-[#0071E3]/10 text-[#0071E3]',
  }[tone];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-[-0.01em] ${map} ${className}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="w-12 h-12 rounded-[16px] bg-[#F2F2F7] text-[#6E6E73] flex items-center justify-center mb-3.5">
        {icon}
      </div>
      <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">{title}</h3>
      <p className="text-[13px] text-[#6E6E73] mt-1 max-w-xs leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-[16px] bg-black/[0.05] ${className}`} />;
}
