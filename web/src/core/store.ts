// What this app keeps in the browser. Its own prefix: Nghe Nối Âm lives on the same address and must never see these keys.
import { useSyncExternalStore } from 'react';

export const PREFIX = 'dich-cau:';
type Shape = Record<string, unknown>;
const kept = new Map<string, unknown>();
const listeners = new Set<() => void>();
const writers = new Set<(key: string) => void>();
/** Told the key of every value this page writes (not what another tab wrote). */
export const onWrite = (f: (key: string) => void): void => void writers.add(f);
const ls = (): Storage | undefined => {
  try {
    return globalThis.window?.localStorage;
  } catch {
    return undefined;
  }
};

export interface Stored<T> {
  get(): T;
  /** Returns false when the browser refused to keep it (storage full or blocked): it then lasts until the page closes. */
  set(next: T): boolean;
  use(): T;
}

/** One key. `clean` turns whatever is stored (nothing, an old shape, a broken file) into a value the app can use. */
export function stored<T>(key: string, clean: (raw: unknown) => T): Stored<T> {
  const read = (): T => {
    if (!kept.has(key)) {
      let raw: unknown;
      try {
        raw = JSON.parse(ls()?.getItem(PREFIX + key) ?? 'null');
      } catch {
        raw = null;
      }
      kept.set(key, clean(raw));
    }
    return kept.get(key) as T;
  };
  return {
    get: read,
    set(next) {
      kept.set(key, next);
      let ok = false;
      try {
        ls()?.setItem(PREFIX + key, JSON.stringify(next));
        ok = !!ls();
      } catch {
        ok = false;
      }
      listeners.forEach((f) => f());
      writers.forEach((f) => f(key));
      return ok;
    },
    use: () => useSyncExternalStore(subscribe, read, read),
  };
}

function subscribe(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
/** Read everything again: another tab wrote, or a backup was restored. */
export function forget(): void {
  kept.clear();
  listeners.forEach((f) => f());
}
globalThis.window?.addEventListener?.('storage', (e) => {
  if (e.key === null || e.key.startsWith(PREFIX)) forget();
});

export const isObject = (v: unknown): v is Shape => typeof v === 'object' && v !== null && !Array.isArray(v);
