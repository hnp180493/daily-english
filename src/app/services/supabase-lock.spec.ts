import { zoneSafeNavigatorLock } from './supabase-lock';

const tick = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

/** Holds `name` from outside (like another tab or a getSession in flight) until release() is called. */
async function holdLock(name: string): Promise<{ release: () => Promise<void> }> {
  let free!: () => void;
  const held = new Promise<void>((r) => (free = r));
  const done = navigator.locks.request(name, () => held);
  await tick(10);
  return {
    release: async () => {
      free();
      await done;
    },
  };
}

describe('zoneSafeNavigatorLock', () => {
  let name: string;
  let consoleError: jasmine.Spy;

  beforeEach(() => {
    name = `lock:test-${Math.random().toString(36).slice(2)}`;
    consoleError = spyOn(console, 'error').and.callThrough();
  });

  it('runs fn under the lock and returns its value', async () => {
    const result = await zoneSafeNavigatorLock(name, -1, async () => {
      const state = await navigator.locks.query();
      return state.held?.some((l) => l.name === name);
    });
    expect(result).toBeTrue();
  });

  it('a busy lock with acquireTimeout 0 throws an acquire timeout to the caller, and nothing is logged', async () => {
    const other = await holdLock(name);
    let ran = false;
    let caught: any = null;
    try {
      await zoneSafeNavigatorLock(name, 0, async () => {
        ran = true;
      });
    } catch (e) {
      caught = e;
    }
    await tick(30); // zone.js reports an unhandled rejection after the microtask drain
    await other.release();

    expect(ran).toBeFalse();
    expect(caught?.isAcquireTimeout).toBeTrue();
    expect(String(caught?.message)).toContain('immediately failed');
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('a failing fn rejects to the caller only (no unhandled rejection logged) and frees the lock', async () => {
    const boom = new Error('boom');
    await expectAsync(zoneSafeNavigatorLock(name, -1, async () => Promise.reject(boom))).toBeRejectedWith(boom);
    await tick(30);
    expect(consoleError).not.toHaveBeenCalled();
    await expectAsync(zoneSafeNavigatorLock(name, 0, async () => 'free again')).toBeResolvedTo('free again');
  });

  it('waits for a lock held elsewhere when acquireTimeout is negative', async () => {
    const other = await holdLock(name);
    let ran = false;
    const pending = zoneSafeNavigatorLock(name, -1, async () => {
      ran = true;
      return 1;
    });
    await tick(20);
    expect(ran).toBeFalse();
    await other.release();
    await expectAsync(pending).toBeResolvedTo(1);
  });

  it('is exclusive: concurrent callers run one after the other', async () => {
    const order: string[] = [];
    const job = (id: string) =>
      zoneSafeNavigatorLock(name, -1, async () => {
        order.push(`${id}+`);
        await tick(10);
        order.push(`${id}-`);
      });
    await Promise.all([job('a'), job('b')]);
    expect(order).toEqual(['a+', 'a-', 'b+', 'b-']);
  });

  it('a positive acquireTimeout gives up while the lock stays busy', async () => {
    const other = await holdLock(name);
    await expectAsync(zoneSafeNavigatorLock(name, 30, async () => 'late')).toBeRejected();
    await other.release();
  });
});
