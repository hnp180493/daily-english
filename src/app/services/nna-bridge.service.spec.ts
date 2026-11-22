import { TestBed } from '@angular/core/testing';
import { supabaseClient } from './supabase.client';
import {
  combinedStreak,
  ListenClock,
  listeningEntryId,
  localDay,
  MAX_SPAN_MS,
  NnaBridgeService,
} from './nna-bridge.service';

describe('nna-bridge helpers', () => {
  it('localDay is the local calendar day', () => {
    expect(localDay(new Date(2026, 10, 2, 23, 59))).toBe('2026-11-02');
  });

  it('entry id: one per track per day, lowercase and safe for the server pattern', () => {
    expect(listeningEntryId('news-01', '2026-11-22')).toBe('de-news-01-20261122');
    expect(listeningEntryId('Tin Tức_Đặc biệt!', '2026-11-22')).toBe('de-tin-tuc-dac-biet-20261122');
    expect(listeningEntryId('***', '2026-11-22')).toBe('de-track-20261122');
    const long = listeningEntryId('x'.repeat(200), '2026-11-22');
    expect(long).toMatch(/^de-[a-z0-9-]{1,70}$/);
  });

  it('ListenClock counts only spoken spans, caps a stuck one, and starts over after take()', () => {
    const c = new ListenClock();
    c.start(0);
    c.stop(10_000); // 10 s
    c.stop(50_000); // already stopped: nothing
    c.start(60_000);
    c.start(65_000); // restart closes the running span: +5 s
    c.stop(10 * 60_000); // stuck utterance: capped
    expect(c.take(10 * 60_000)).toBe(Math.round((10_000 + 5_000 + MAX_SPAN_MS) / 1000));
    expect(c.take(20 * 60_000)).toBe(0);
  });

  it('combined streak counts days of either app, ending today or yesterday', () => {
    const today = new Date(2026, 10, 22, 9);
    expect(combinedStreak(['2026-11-20', '2026-11-21', '2026-11-22'], today)).toBe(3);
    expect(combinedStreak(['2026-11-20', '2026-11-21'], today)).toBe(2); // nothing yet today: still alive
    expect(combinedStreak(['2026-11-19', '2026-11-21', '2026-11-22'], today)).toBe(2);
    expect(combinedStreak(['2026-11-19'], today)).toBe(0);
    expect(combinedStreak([], today)).toBe(0);
  });
});

describe('NnaBridgeService', () => {
  let service: NnaBridgeService;
  let rpc: jasmine.Spy;

  const signedIn = (yes: boolean) =>
    spyOn(supabaseClient.auth, 'getSession').and.resolveTo({
      data: { session: yes ? ({ user: { id: 'u1' } } as never) : null },
      error: null,
    } as never);

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(NnaBridgeService);
    rpc = spyOn(supabaseClient, 'rpc');
  });

  it('reports a visit of 30 s or more with the day, the entry id and a titled entry', async () => {
    signedIn(true);
    rpc.and.resolveTo({ data: { ok: true }, error: null } as never);
    await service.reportListening('news-01', 'Morning news', 95, new Date(2026, 10, 22, 8));
    expect(rpc).toHaveBeenCalledOnceWith('nna_add_listening', {
      p_id: 'de-news-01-20261122',
      p_day: '2026-11-22',
      p_seconds: 95,
      p_title: 'Daily English: Morning news',
    });
  });

  it('sends nothing for a short visit or when signed out', async () => {
    const session = signedIn(true);
    await service.reportListening('news-01', 'x', 12);
    session.and.resolveTo({ data: { session: null }, error: null } as never);
    await service.reportListening('news-01', 'x', 300);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a server error (e.g. migration not run) is swallowed', async () => {
    signedIn(true);
    rpc.and.resolveTo({ data: null, error: { message: 'function does not exist' } } as never);
    spyOn(console, 'warn');
    await expectAsync(service.reportListening('t', 'x', 120)).toBeResolved();
  });

  it('sharedDays maps rows and returns null when signed out or on error', async () => {
    const session = signedIn(true);
    rpc.and.resolveTo({ data: [{ day: '2026-11-21', nna: true, de: false }, { day: '2026-11-22', nna: true, de: true }, null], error: null } as never);
    expect(await service.sharedDays()).toEqual([
      { day: '2026-11-21', nna: true, de: false },
      { day: '2026-11-22', nna: true, de: true },
    ]);
    rpc.and.resolveTo({ data: null, error: { message: 'x' } } as never);
    spyOn(console, 'warn');
    expect(await service.sharedDays()).toBeNull();
    session.and.resolveTo({ data: { session: null }, error: null } as never);
    expect(await service.sharedDays()).toBeNull();
  });
});
