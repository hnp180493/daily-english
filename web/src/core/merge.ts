// Everything that follows the learner from one machine to another, as one document, and how two copies become one.
// Merging is the same in any order and any number of times (merge.test.ts), so no machine has to know what another did.
import { cleanGone, cleanOwn, goneTexts, ownTexts } from './ownText';
import { find, session } from './plan';
import { cleanProgress, firstOf, LOG_MAX, progress, type Card, type First, type Progress, type Seen, type Try } from './progress';
import { cleanSaved, saved, type Mark, type Saved } from './saved';
import { settings, cleanSettings, type Settings } from './settings';
import { isObject } from './store';
import type { Passage } from './types';

export interface Doc {
  v: 1;
  settings: Pick<Settings, 'level' | 'perDay' | 'fix' | 'at'>;
  progress: Progress;
  own: Passage[];
  gone: string[];
  saved: Saved;
}
/** The stored keys a document is made of. */
export const DOC_KEYS: readonly string[] = ['settings', 'progress', 'own', 'own-gone', 'saved'];
const GONE_MAX = 500;

export function cleanDoc(raw: unknown): Doc {
  const r = isObject(raw) ? raw : {};
  const { level, perDay, fix, at } = cleanSettings(r.settings);
  return { v: 1, settings: { level, perDay, fix, at }, progress: cleanProgress(r.progress), own: cleanOwn(r.own), gone: cleanGone(r.gone), saved: cleanSaved(r.saved) };
}
export const emptyDoc = (): Doc => cleanDoc(null);

type Order<T> = (a: T, b: T) => number;
/** The one that comes last; two that are equal in every respect are the same thing. */
const last = <T>(order: Order<T>, a: T, b: T): T => (order(a, b) >= 0 ? a : b);
const text = (a: unknown, b: unknown): number => {
  const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
  return x < y ? -1 : x > y ? 1 : 0;
};
const union = (a: object, b: object): string[] => [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();

const bySeen: Order<Seen> = (a, b) => a.at - b.at || Number(b.ok) - Number(a.ok) || text(a.day, b.day) || text(a.said ?? '', b.said ?? '') || text(a.fixed ?? '', b.fixed ?? '') || Number('said' in a) - Number('said' in b);
const byFirst: Order<First> = (a, b) => b.at - a.at || text(b, a);
/** The latest grade, with the oldest writing either side knows. */
function mergeSeen(a: Seen, b: Seen): Seen {
  const { first: _, ...now } = last(bySeen, a, b);
  const [x, y] = [firstOf(a), firstOf(b)];
  const first = x && y ? last(byFirst, x, y) : (x ?? y);
  const own = firstOf(now);
  return first && !(own && byFirst(first, own) === 0) ? { ...now, first } : now;
}
/** When a card last moved: the last time its sentence, or one of its structure's short sentences, was graded. */
function moves(p: Progress): Map<string, number> {
  const at = new Map<string, number>();
  for (const [id, s] of Object.entries(p.seen)) {
    const card = id.startsWith('f:') ? id.split(':').slice(0, 2).join(':') : id;
    at.set(card, Math.max(at.get(card) ?? 0, s.at));
  }
  return at;
}
/** Two cards moved at the same moment: the one that comes back sooner. */
const byNeed: Order<Card> = (a, b) => text(b.due, a.due) || b.step - a.step || a.miss - b.miss;

function mergeProgress(a: Progress, b: Progress): Progress {
  const out: Progress = { cards: {}, seen: {}, log: [] };
  for (const id of union(a.seen, b.seen)) out.seen[id] = a.seen[id] && b.seen[id] ? mergeSeen(a.seen[id], b.seen[id]) : (a.seen[id] ?? b.seen[id]);
  const [atA, atB] = [moves(a), moves(b)];
  for (const id of union(a.cards, b.cards)) {
    const [x, y] = [a.cards[id], b.cards[id]];
    const newer = (atA.get(id) ?? 0) - (atB.get(id) ?? 0);
    // no card on the side that graded the sentence last = it is learned and does not come back
    const card = newer > 0 ? x : newer < 0 ? y : x && y ? last(byNeed, x, y) : (x ?? y);
    if (card) out.cards[id] = card;
  }
  const log = new Map<string, Try>();
  for (const t of [...a.log, ...b.log]) {
    const key = `${t.at} ${t.id}`;
    const other = log.get(key);
    log.set(key, other ? last(text, other, t) : t);
  }
  out.log = [...log.values()].sort((x, y) => x.at - y.at || text(x.id, y.id)).slice(-LOG_MAX);
  return out;
}

/** Kept or taken out: what was done last. At the same moment: kept. */
const byMark: Order<Mark> = (a, b) => a.at - b.at || Number(!a.off) - Number(!b.off);
const mergeSaved = (a: Saved, b: Saved): Saved => Object.fromEntries(union(a, b).map((id) => [id, a[id] && b[id] ? last(byMark, a[id], b[id]) : (a[id] ?? b[id])]));

export function mergeDocs(a: Doc, b: Doc): Doc {
  // newest first, and the ids carry the time they were made
  const down = (x: string, y: string) => y.length - x.length || text(y, x);
  const gone = [...new Set([...a.gone, ...b.gone])].sort(down).slice(0, GONE_MAX);
  const own = new Map<string, Passage>();
  for (const p of [...a.own, ...b.own]) if (!gone.includes(p.id)) own.set(p.id, own.has(p.id) ? last(text, own.get(p.id)!, p) : p);
  return {
    v: 1,
    // (`fix` off wins a tie: a tab from before it existed sends the same settings back without it)
    settings: last((x, y) => Number(x.level > 0) - Number(y.level > 0) || x.at - y.at || x.level - y.level || x.perDay - y.perDay || Number(y.fix) - Number(x.fix), a.settings, b.settings),
    progress: mergeProgress(a.progress, b.progress),
    own: [...own.values()].sort((x, y) => down(x.id, y.id)),
    gone,
    saved: mergeSaved(a.saved, b.saved),
  };
}

/** The same document always gives the same text. */
export function docText(d: Doc): string {
  const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : isObject(v) ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, sorted(v[k])])) : v);
  return JSON.stringify(sorted(d));
}

export const localDoc = (): Doc => cleanDoc({ settings: settings.get(), progress: progress.get(), own: ownTexts.get(), gone: goneTexts.get(), saved: saved.get() });
/** Puts a document in this browser's place; the theme and the machine's own things stay. */
export function applyDoc(d: Doc): void {
  settings.set({ ...settings.get(), ...d.settings });
  progress.set(d.progress);
  goneTexts.set(d.gone);
  ownTexts.set(d.own);
  saved.set(d.saved);
  // a session on a text that is not here any more cannot go on
  const now = session.get();
  const s = now?.under ?? now;
  if ([...(now?.items ?? []), ...(s?.items ?? [])].some((id) => !find(id))) return void session.set(null);
  if (!s?.at) return;
  // sentences done on another machine since this session began are not asked again; the one on screen is left alone
  const open = globalThis.window?.location?.hash === '#/dich' || !!s.log[s.i] || !!s.text.trim();
  const from = open ? s.i + 1 : s.i;
  const keep = s.items.map((id, k) => k < from || !((d.progress.seen[id]?.at ?? 0) > s.at!));
  if (keep.every(Boolean)) return;
  const items = s.items.filter((_, k) => keep[k]);
  const rest = items.length > s.i ? { ...s, items, log: s.log.filter((_, k) => keep[k]) } : null;
  session.set(rest && now?.under ? { ...now, under: rest } : rest);
}
