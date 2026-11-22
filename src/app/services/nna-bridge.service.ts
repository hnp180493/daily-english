import { Injectable } from '@angular/core';
import { supabaseClient } from './supabase.client';

/**
 * Data shared with Nghe Nối Âm (hnp180493.github.io/english-listening), the listening app that signs in with the
 * same Google account on this Supabase project. Two Postgres functions (supabase-migrations/19-…):
 *  - nna_add_listening: minutes listened here go into Nghe Nối Âm's "Nhật ký nghe" (one direction);
 *  - shared_learning_days: the days studied in either app, read only, for a streak that counts both.
 * Everything is best effort: signed out, offline, or the migration not run → nothing happens, nothing breaks.
 */

/** Below this much listening in one visit nothing is sent (the log counts whole minutes). */
export const MIN_REPORT_SECONDS = 30;
/** One utterance never counts longer than this (a stuck speech engine must not log hours). */
export const MAX_SPAN_MS = 120_000;

/** Local calendar day 'YYYY-MM-DD'. */
export function localDay(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** One Nghe Nối Âm log entry per track per day: 'de-<track>-<yyyymmdd>' (lowercase, [a-z0-9-], ≤ 73 chars). */
export function listeningEntryId(trackId: string, day: string): string {
  const slug =
    trackId
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'track';
  return `de-${slug}-${day.replace(/-/g, '')}`;
}

/** Spoken time of a listening visit: start/stop around each utterance, capped per span. */
export class ListenClock {
  private startedAt: number | null = null;
  private totalMs = 0;

  start(now: number = Date.now()): void {
    this.stop(now);
    this.startedAt = now;
  }

  stop(now: number = Date.now()): void {
    if (this.startedAt === null) return;
    this.totalMs += Math.min(MAX_SPAN_MS, Math.max(0, now - this.startedAt));
    this.startedAt = null;
  }

  /** Stops, returns the whole seconds counted so far and starts over at 0. */
  take(now: number = Date.now()): number {
    this.stop(now);
    const s = Math.round(this.totalMs / 1000);
    this.totalMs = 0;
    return s;
  }
}

export interface SharedDay {
  day: string;
  nna: boolean;
  de: boolean;
}

/** Consecutive study days ending today (or yesterday when nothing yet today), counting both apps. */
export function combinedStreak(days: readonly string[], today: Date = new Date()): number {
  const set = new Set(days);
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!set.has(localDay(cursor))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (set.has(localDay(cursor))) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

@Injectable({ providedIn: 'root' })
export class NnaBridgeService {
  private warned = false;

  private async signedIn(): Promise<boolean> {
    try {
      const { data } = await supabaseClient.auth.getSession();
      return !!data.session?.user;
    } catch {
      return false;
    }
  }

  private warnOnce(what: string, err: unknown): void {
    if (this.warned) return;
    this.warned = true;
    console.warn(`[NnaBridge] ${what} unavailable`, err);
  }

  /** Adds `seconds` of listening to Nghe Nối Âm's log (only for learners who use it; the server decides). */
  async reportListening(trackId: string, title: string, seconds: number, when: Date = new Date()): Promise<void> {
    if (!Number.isFinite(seconds) || seconds < MIN_REPORT_SECONDS) return;
    if (!(await this.signedIn())) return;
    const day = localDay(when);
    const { error } = await supabaseClient.rpc('nna_add_listening', {
      p_id: listeningEntryId(trackId, day),
      p_day: day,
      p_seconds: Math.min(4 * 3600, Math.round(seconds)),
      p_title: `Daily English: ${title}`.slice(0, 120),
    });
    if (error) this.warnOnce('nna_add_listening', error);
  }

  /** Days studied in either app (last ~13 months); null when signed out or unavailable. */
  async sharedDays(): Promise<SharedDay[] | null> {
    if (!(await this.signedIn())) return null;
    let tz = 'Asia/Ho_Chi_Minh';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
    } catch {
      // keep the default
    }
    const { data, error } = await supabaseClient.rpc('shared_learning_days', { p_tz: tz });
    if (error) {
      this.warnOnce('shared_learning_days', error);
      return null;
    }
    return Array.isArray(data)
      ? data
          .filter((r): r is { day: string; nna: boolean; de: boolean } => !!r && typeof r.day === 'string')
          .map((r) => ({ day: r.day.slice(0, 10), nna: r.nna === true, de: r.de === true }))
      : null;
  }
}
