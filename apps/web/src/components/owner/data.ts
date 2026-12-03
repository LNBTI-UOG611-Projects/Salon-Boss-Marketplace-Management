'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

/**
 * Loads Owner data from the API.
 * - Keeps the previous result on screen while a new one loads (no flashing).
 * - Ignores replies that arrive after a newer request (fast filter changes never show stale data).
 * - Never throws: errors are returned so each section can show its own retry.
 */
export function useOwnerQuery<T>(path: string | null, options: { refreshMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const id = ++latest.current;
    setLoading(true);
    try {
      const result = await apiFetch<T>(path);
      if (id !== latest.current) return;
      setData(result);
      setError(null);
    } catch (e) {
      if (id !== latest.current) return;
      setError((e as Error).message);
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!options.refreshMs || !path) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, options.refreshMs);
    return () => window.clearInterval(timer);
  }, [options.refreshMs, path, load]);

  // Stop late replies updating a screen that has been left: a newer id makes them stale.
  useEffect(() => () => void latest.current++, []);

  return { data, error, loading, reload: load, setData };
}

/**
 * Sends an Owner action (approve, save, publish...). While one is running, further clicks are
 * ignored, so a decision can never be sent twice from the same screen. The server also refuses
 * duplicates on its side.
 */
export function useOwnerAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const send = useCallback(async <R = unknown>(path: string, method: 'POST' | 'PUT' | 'PATCH', body?: unknown): Promise<R | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      return await apiFetch<R>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      setError((e as Error).message);
      return undefined;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, error, setError, send };
}

/** Builds a query string, leaving out empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') out.set(k, String(v));
  const s = out.toString();
  return s ? `?${s}` : '';
}

/* ---------------- Formatting ---------------- */

const intlLocale = (locale: string) => (locale === 'si' ? 'si-LK' : 'en-LK');

export function fmtNumber(n: number | string | null | undefined, locale = 'en'): string {
  return Number(n ?? 0).toLocaleString(intlLocale(locale));
}

/** LKR amounts always show two decimals. */
export function fmtMoney(n: number | string | null | undefined, locale = 'en'): string {
  return Number(n ?? 0).toLocaleString(intlLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtDate(iso: string | null | undefined, locale = 'en'): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(intlLocale(locale), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtDateTime(iso: string | null | undefined, locale = 'en'): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(intlLocale(locale), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Value for <input type="datetime-local"> in the visitor's time zone. */
export function toLocalInput(d: Date): string {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** Downloads rows as an Excel-compatible CSV file made in the browser (used for on-screen lists). */
export function downloadCsv(fileName: string, header: string[], rows: (string | number | null | undefined)[][]): void {
  const cell = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const text = '﻿' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
