'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './ui';

/** Search control that occupies an icon-sized footprint until a page-specific search is needed. */
export function CompactSearch({
  value,
  onChange,
  label,
  placeholder,
  closeLabel,
  clearLabel,
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  closeLabel: string;
  clearLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(Boolean(value));
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <button
        ref={trigger}
        type="button"
        aria-label={value ? `${label}: ${value}` : label}
        title={value || label}
        onClick={() => setOpen(true)}
        className={`hdr-btn relative flex h-10 max-w-[min(42vw,180px)] shrink-0 items-center justify-center gap-1.5 rounded-xl text-on-surface-variant ${value ? 'w-auto border border-brand-blue bg-brand-blue-soft px-2 text-brand-blue' : 'w-10'} ${className}`}
      >
        <Icon name="search" className="!text-[19px]" />
        {value && <span className="min-w-0 truncate text-label-sm">{value}</span>}
      </button>
    );
  }

  return (
    <div className={`field-well flex h-10 min-w-0 max-w-full flex-1 items-center gap-2 rounded-xl px-3 ${className}`}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <Icon name="search" className="shrink-0 !text-[18px] text-on-surface-variant" />
      <input
        ref={input}
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-body-sm text-on-surface outline-none placeholder:text-on-surface-variant"
      />
      {value && (
        <button type="button" onClick={() => { onChange(''); input.current?.focus(); }} aria-label={clearLabel} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container">
          <Icon name="close" className="!text-[17px]" />
        </button>
      )}
      <button type="button" onClick={() => { setOpen(false); window.requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true })); }} aria-label={closeLabel} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container">
        <Icon name="close" className="!text-[17px]" />
      </button>
    </div>
  );
}
