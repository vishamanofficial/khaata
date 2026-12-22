'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface PickerOption {
  value: string;
  label: string;
  sublabel?: string;
  dotColor?: string;
}

export function Picker({
  value,
  options,
  placeholder = 'Select',
  onChange,
  align = 'right',
  pill = false,
}: {
  value: string;
  options: PickerOption[];
  placeholder?: string;
  onChange: (value: string) => void;
  align?: 'left' | 'right' | 'center';
  pill?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const popoverAlign =
    align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : align === 'left'
      ? 'left-0'
      : 'right-0';

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 transition-all cursor-pointer select-none focus:outline-none ${
          pill
            ? 'rounded-full bg-[#F2F2F7] hover:bg-[#E8E8ED] px-3 py-1 text-[12px] font-semibold text-[#1D1D1F]'
            : 'text-[14px] font-medium text-[#1D1D1F] hover:text-[#0071E3] py-0.5'
        }`}
      >
        {selected?.dotColor && (
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: selected.dotColor }}
          />
        )}
        <span className={selected ? '' : 'text-[#AEAEB2]'}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#8E8E93] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 ${popoverAlign} z-[80] w-56 max-h-60 overflow-y-auto no-scrollbar rounded-[18px] bg-white/95 backdrop-blur-2xl border border-black/[0.08] shadow-[0_14px_38px_rgba(0,0,0,0.14),0_2px_8px_rgba(0,0,0,0.06)] p-1.5 animate-sheet-up`}
        >
          {options.length === 0 ? (
            <div className="px-3 py-2.5 text-[12px] text-[#8E8E93] text-center">No options</div>
          ) : (
            options.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0071E3]/[0.10] text-[#0071E3]'
                      : 'text-[#1D1D1F] hover:bg-black/[0.045]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {opt.dotColor && (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: opt.dotColor }}
                      />
                    )}
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-medium truncate">
                        {opt.label}
                      </span>
                      {opt.sublabel && (
                        <span className="block text-[11px] text-[#8E8E93] truncate">
                          {opt.sublabel}
                        </span>
                      )}
                    </span>
                  </span>
                  {active && <Check className="w-4 h-4 shrink-0 text-[#0071E3]" strokeWidth={2.5} />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
