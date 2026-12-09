'use client';
import { MAX_COMPARE } from '@bossone/shared';
import { useSyncExternalStore } from 'react';

/** A product picked for comparison (H16). Kept in this browser so the tray survives page changes. */
export interface CompareItem {
  id: string;
  name: string;
  image: string | null;
}

const KEY = 'bossone.compare';
const EMPTY: CompareItem[] = [];
let items: CompareItem[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    if (Array.isArray(raw)) {
      items = raw
        .filter((x): x is CompareItem => !!x && typeof x.id === 'string' && typeof x.name === 'string')
        .slice(0, MAX_COMPARE)
        .map((x) => ({ id: x.id, name: x.name, image: typeof x.image === 'string' ? x.image : null }));
    }
  } catch {
    items = EMPTY; // storage blocked or broken: start empty
  }
  // Another tab changed the list.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    loaded = false;
    load();
    emit();
  });
}

function save(next: CompareItem[]) {
  items = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the list still works for this page.
  }
  emit();
}

function emit() {
  for (const l of listeners) l();
}

export const compareStore = {
  get(): CompareItem[] {
    load();
    return items;
  },
  has(id: string) {
    return compareStore.get().some((x) => x.id === id);
  },
  /** Adds the product; returns false when the tray is already full. */
  add(item: CompareItem): boolean {
    const list = compareStore.get();
    if (list.some((x) => x.id === item.id)) return true;
    if (list.length >= MAX_COMPARE) return false;
    save([...list, item]);
    return true;
  },
  /** Swaps one product for another in the same slot. */
  replace(oldId: string, item: CompareItem) {
    const list = compareStore.get().filter((x) => x.id !== item.id);
    const i = list.findIndex((x) => x.id === oldId);
    if (i === -1) return compareStore.add(item);
    save([...list.slice(0, i), item, ...list.slice(i + 1)]);
    return true;
  },
  remove(id: string) {
    save(compareStore.get().filter((x) => x.id !== id));
  },
  clear() {
    save(EMPTY);
  },
  /** Fills the tray from a shared /compare link. */
  set(list: CompareItem[]) {
    save(list.slice(0, MAX_COMPARE));
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useCompare(): CompareItem[] {
  return useSyncExternalStore(compareStore.subscribe, compareStore.get, () => EMPTY);
}
