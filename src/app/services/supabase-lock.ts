import { NavigatorLockAcquireTimeoutError } from '@supabase/supabase-js';

/**
 * The auth lock for the main Supabase client: the same exclusive Web Locks lock supabase-js uses by default
 * (`navigatorLock`, one lock per storage key, shared by every tab), but safe under zone.js.
 *
 * Why: the app runs zone.js, so the Angular build turns async functions into ZoneAwarePromises. supabase-js's
 * `navigatorLock` hands such a promise to the native `navigator.locks.request()` and lets it reject (the auto
 * refresh tick asks with `acquireTimeout` 0 every 30 s and gets "Acquiring an exclusive Navigator LockManager lock
 * … immediately failed" whenever a `getSession()` here or another tab holds the lock). The native side attaches
 * its handler a microtask too late, so zone.js reports the rejection as unhandled and logs it with console.error,
 * although supabase-js catches it and simply skips that tick.
 *
 * Here the callback given to the LockManager never rejects: it returns the outcome as a value, and the error
 * (busy lock or a failure of `fn`) is thrown afterwards to the awaiting caller, exactly as supabase-js expects
 * (`isAcquireTimeout` on a busy lock).
 */
type Outcome<R> = { kind: 'busy' } | { kind: 'done'; value: R } | { kind: 'failed'; error: unknown };

export async function zoneSafeNavigatorLock<R>(
  name: string,
  acquireTimeout: number,
  fn: () => Promise<R>
): Promise<R> {
  const locks = globalThis.navigator?.locks;
  if (!locks) {
    // Same as supabase-js without the LockManager API (its lockNoOp)
    return await fn();
  }

  const abort = new AbortController();
  const timer = acquireTimeout > 0 ? setTimeout(() => abort.abort(), acquireTimeout) : undefined;
  const options: LockOptions =
    acquireTimeout === 0 ? { mode: 'exclusive', ifAvailable: true } : { mode: 'exclusive', signal: abort.signal };

  let outcome: Outcome<R>;
  try {
    outcome = await locks.request(name, options, async (lock): Promise<Outcome<R>> => {
      // A null lock without ifAvailable means a browser off the spec: run anyway, like supabase-js does
      if (!lock && acquireTimeout === 0) return { kind: 'busy' };
      try {
        return { kind: 'done', value: await fn() };
      } catch (error) {
        return { kind: 'failed', error };
      }
    });
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }

  if (outcome.kind === 'busy') {
    throw new NavigatorLockAcquireTimeoutError(
      `Acquiring an exclusive Navigator LockManager lock "${name}" immediately failed`
    );
  }
  if (outcome.kind === 'failed') throw outcome.error;
  return outcome.value;
}
