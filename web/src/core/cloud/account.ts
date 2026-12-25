// Signing in with Google and keeping the learner's document in step with the account. Everything the app does works without it:
// a round that fails is tried again later, and nothing waits for one.
//
// The session is the one supabase-js keeps, so on one address a sign-in in Nghe Nối Âm is a sign-in here, and the other way
// round. Both refresh it under the same lock: a refresh token is good for one use.
import { useSyncExternalStore } from 'react';
import { applyDoc, cleanDoc, DOC_KEYS, localDoc, type Doc } from '../merge';
import { oldTexts, ownTexts } from '../ownText';
import { session } from '../plan';
import { isObject, onWrite, PREFIX, stored } from '../store';
import { authorizeUrl, challengeFor, exchangeCode, needsRefresh, newVerifier, readCallback, refreshSession, sessionFromShared, sharedSessionKey, signOutRemote, type CloudSession } from './auth';
import { cloud } from './config';
import { NewerApp, round, type Memory, type Place, type Remote, type Row } from './sync';

export type State = 'none' | 'out' | 'entering' | 'ended' | 'syncing' | 'synced' | 'waiting' | 'failed';
export interface Account {
  /** none: this build has no account. ended: the session ran out. waiting: no network. */
  state: State;
  name: string;
  email: string;
  /** Last time this browser and the account held the same; 0 = nothing to keep yet. */
  at: number;
  why: string;
}
const SESSION_KEY = cloud ? (sharedSessionKey(cloud.url) ?? `${PREFIX}session-token`) : '';
const LOGIN_KEY = `${PREFIX}login`;
const LOGIN_MAX_MS = 30 * 60_000;
const AGAIN = 'Chưa lưu được lên tài khoản. App sẽ tự thử lại.';
const SOON_MS = 8_000;
const LOOK_AGAIN_MS = 60_000;
const RETRY_MS = 120_000;

const readJson = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};
const load = (): CloudSession | null => sessionFromShared(readJson(SESSION_KEY));
const start: Account = { state: cloud ? 'out' : 'none', name: '', email: '', at: 0, why: '' };
const who = (s: CloudSession) => ({ name: s.user.name ?? '', email: s.user.email ?? '' });
const first = cloud && globalThis.window ? load() : null;
let shown: Account = first ? { ...start, state: 'syncing', ...who(first) } : start;
const watchers = new Set<() => void>();
function show(x: Partial<Account>): void {
  shown = { ...shown, ...x };
  watchers.forEach((f) => f());
}
// Back from Google's page without signing in: the browser shows this page as it was left
globalThis.window?.addEventListener?.('pageshow', (e) => e.persisted && shown.state === 'entering' && show({ ...start }));
const watch = (f: () => void) => {
  watchers.add(f);
  return () => void watchers.delete(f);
};
export const useAccount = (): Account => useSyncExternalStore(watch, () => shown);

const get = (input: string, init?: RequestInit): Promise<Response> => fetch(input, init);

// ── the session ──
class Ended extends Error {}
class Offline extends Error {}
const locked = <T>(f: () => Promise<T>): Promise<T> => (navigator.locks ? (navigator.locks.request(`lock:${SESSION_KEY}`, f) as Promise<T>) : f());

/** A token the server takes; `refused` = one it just did not. */
async function token(user: string, refused?: string): Promise<string> {
  const good = (s: CloudSession): boolean => s.user.id === user && s.accessToken !== refused && !needsRefresh(s, Date.now());
  const s = load();
  if (s && good(s)) return s.accessToken;
  return locked(async () => {
    const now = load(); // another tab, or Nghe Nối Âm, may have done it while this one waited
    if (!now || now.user.id !== user) throw new Ended();
    if (good(now)) return now.accessToken;
    const r = await refreshSession(cloud!, now.refreshToken, get);
    if (!r.ok) {
      if (r.kind !== 'invalid') throw new Offline(r.message);
      if (load()?.refreshToken === now.refreshToken) localStorage.removeItem(SESSION_KEY);
      throw new Ended();
    }
    if (load()?.user.id !== user) {
      void signOutRemote(cloud!, r.session.accessToken, get); // signed out meanwhile: keeping it would undo that
      throw new Ended();
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(r.stored));
    return r.session.accessToken;
  });
}

// ── the row ──
function remoteOf(user: string): Remote {
  const mine = `daily_english_sync?user_id=eq.${user}`;
  async function ask(path: string, init: RequestInit = {}, refused?: string): Promise<{ status: number; rows: { rev: number; value?: string }[] }> {
    const t = await token(user, refused);
    let res: Response;
    let json: unknown;
    try {
      res = await get(`${cloud!.url}/rest/v1/${path}`, { ...init, headers: { apikey: cloud!.key, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', Prefer: 'return=representation' } });
      json = await res.json();
    } catch {
      throw new Offline(); // an answer cut short is never "nothing there"
    }
    if (res.status === 401 && refused === undefined) return ask(path, init, t);
    if (res.status === 401) throw new Ended();
    if (res.status === 409) return { status: 409, rows: [] };
    if (!res.ok || !Array.isArray(json)) throw new Error(`server ${res.status}`);
    return { status: res.status, rows: json.filter((r): r is { rev: number; value?: string } => isObject(r) && typeof r.rev === 'number') };
  }
  return {
    rev: async () => (await ask(`${mine}&select=rev`)).rows[0]?.rev ?? null,
    async read() {
      const r = (await ask(`${mine}&select=rev,value`)).rows[0];
      return r && typeof r.value === 'string' ? { rev: r.rev, value: r.value } : null;
    },
    async write(value, base) {
      const init = { method: base === null ? 'POST' : 'PATCH', body: JSON.stringify({ value }) };
      return (await ask(base === null ? 'daily_english_sync?select=rev' : `${mine}&rev=eq.${base}&select=rev`, init)).rows[0]?.rev ?? null;
    },
  };
}

// ── rounds ──
const memory = stored<Memory>('synced', (r) => (isObject(r) && typeof r.owner === 'string' && typeof r.synced === 'string' ? { owner: r.owner, synced: r.synced } : { owner: '', synced: '' }));
let applying = false;
const asideKey = (user: string) => `${PREFIX}aside-${user}`;
const place: Place = {
  local: localDoc,
  apply(d) {
    applying = true;
    applyDoc(d);
    applying = false;
  },
  memory: memory.get,
  remember(m) {
    if (memory.get().owner && memory.get().owner !== m.owner) session.set(null); // another learner's unfinished session
    memory.set(m);
  },
  aside(user): Doc | null {
    const raw = readJson(asideKey(user));
    return raw ? cleanDoc(raw) : null;
  },
  putAside(user, d) {
    if (d) localStorage.setItem(asideKey(user), JSON.stringify(d));
    else localStorage.removeItem(asideKey(user));
  },
};

let seen: Row | null = null;
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastLook = 0;

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = one().finally(() => {
    running = null;
    if (again) {
      again = false;
      soon();
    }
  });
  return running;
}
function soon(): void {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), SOON_MS);
}

async function one(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  const s = cloud && load();
  if (!s) return;
  const user = s.user.id;
  if (memory.get().owner !== user) seen = null;
  lastLook = Date.now();
  show({ state: 'syncing', ...who(s), why: '' });
  const still = () => load()?.user.id === user;
  try {
    seen = await round(user, remoteOf(user), place, seen, still);
    if (!still()) return;
    if (takeOldTexts(user)) soon();
    show({ state: 'synced', at: seen ? Date.now() : 0 }); // no row: nothing learned yet
  } catch (e) {
    seen = null;
    if (load()) timer = setTimeout(() => void syncNow(), RETRY_MS);
    if (e instanceof Ended) show(load() ? { state: 'failed', why: AGAIN } : { state: 'ended' });
    else if (e instanceof Offline) show({ state: 'waiting' });
    else show({ state: 'failed', why: e instanceof NewerApp ? 'Tài khoản đã được lưu bằng bản app mới hơn. Bạn tải lại trang nha.' : AGAIN });
  }
}

/** Texts made in the old Daily English lie in this browser under the account's name: taken in once. */
function takeOldTexts(user: string): boolean {
  const key = `custom_exercises_${user}`;
  const flag = `${PREFIX}old-${user}`;
  if (localStorage.getItem(flag)) return false;
  const have = new Set(ownTexts.get().map((p) => p.id));
  const add = oldTexts(readJson(key)).filter((p) => !have.has(p.id));
  if (add.length && !ownTexts.set([...ownTexts.get(), ...add])) return false;
  localStorage.setItem(flag, '1');
  return add.length > 0;
}

// ── in and out ──
export async function signIn(): Promise<void> {
  if (!cloud) return;
  show({ state: 'entering', why: '' });
  const verifier = newVerifier();
  localStorage.setItem(LOGIN_KEY, JSON.stringify({ verifier, at: Date.now(), hash: location.hash }));
  location.assign(authorizeUrl(cloud, location.origin + location.pathname, await challengeFor(verifier)));
}

export async function signOut(): Promise<void> {
  const s = load();
  if (!cloud || !s) return;
  await syncNow(); // what is not sent yet goes first; without a network it stays here
  const now = load() ?? s;
  localStorage.removeItem(SESSION_KEY);
  seen = null;
  show({ ...start });
  await signOutRemote(cloud, now.accessToken, get);
}

/** Back from Google with a code in the address: use it, and give the address back as it was. */
async function finishSignIn(): Promise<string | null> {
  const back = readCallback(location.href);
  if (back.kind === 'none') return null;
  const login = readJson(LOGIN_KEY);
  localStorage.removeItem(LOGIN_KEY);
  const hash = isObject(login) && typeof login.hash === 'string' ? login.hash : '';
  history.replaceState(null, '', location.pathname + (hash || '#/'));
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  if (back.kind === 'error') return back.message;
  if (!isObject(login) || typeof login.verifier !== 'string' || Date.now() - Number(login.at) > LOGIN_MAX_MS) return 'Lần đăng nhập này đã quá lâu. Bạn đăng nhập lại nha.';
  show({ state: 'entering' });
  const r = await exchangeCode(cloud!, back.code, login.verifier, get);
  if (!r.ok) return r.message;
  localStorage.setItem(SESSION_KEY, JSON.stringify(r.stored));
  return '';
}

/** Called once, after the first screen is drawn. `tell` shows a short message. */
export async function startAccount(tell: (m: string) => void): Promise<void> {
  if (!cloud) return;
  onWrite((key) => {
    if (!applying && DOC_KEYS.includes(key) && load()) soon();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden ? timer !== undefined : Date.now() - lastLook > LOOK_AGAIN_MS) void syncNow();
  });
  window.addEventListener('online', () => void syncNow());
  window.addEventListener('storage', (e) => {
    // signed in or out in another tab, or in Nghe Nối Âm
    if (e.key !== SESSION_KEY) return;
    const now = load();
    if (!now) show({ ...start });
    else if (shown.state === 'out' || shown.state === 'ended') void syncNow();
  });
  const said = await finishSignIn();
  if (said) tell(said);
  if (!load()) return show({ ...start });
  await syncNow();
  if (said === '' && shown.state === 'synced') tell('Đã đăng nhập. Tiến độ sẽ tự lưu vào tài khoản.');
}
