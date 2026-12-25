import { useSyncExternalStore } from 'react';
import { dayOf, type Day } from '../core/progress';

const watch = (f: () => void) => {
  const timer = setInterval(f, 60_000);
  document.addEventListener('visibilitychange', f);
  window.addEventListener('focus', f);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', f);
    window.removeEventListener('focus', f);
  };
};
const now = (): Day => dayOf();
/** Today, also on a page left open overnight. */
export const useDay = (): Day => useSyncExternalStore(watch, now, now);
