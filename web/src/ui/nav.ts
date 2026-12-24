import { useSyncExternalStore } from 'react';

const read = (): string => globalThis.window?.location.hash || '#/';
const subscribe = (f: () => void) => {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
};
/** The path after "#/", in pieces: "#/bai/di-tre" = ["bai", "di-tre"]. */
export const useRoute = (): string[] => useSyncExternalStore(subscribe, read, read).replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
export const go = (hash: string): void => void (window.location.hash = hash);
