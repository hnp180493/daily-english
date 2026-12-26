// What the learner did and what comes back when. Pure functions over one object, tested in progress.test.ts.
//
// Two kinds of cards. A sentence ("s:di-tre:0") that went wrong comes back as itself. A structure ("f:end-up") always comes
// back in a sentence the learner has not just seen, so it is the structure that is remembered, not the sentence.
import { isObject, stored } from './store';
import { isTopic, type Topic } from './types';

/** Local calendar day, "2026-12-24". */
export type Day = string;
export const dayOf = (t: number | Date = Date.now()): Day => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const addDays = (day: Day, n: number): Day => {
  const [y, m, d] = day.split('-').map(Number);
  return dayOf(new Date(y, m - 1, d + n, 12));
};
export const daysBetween = (a: Day, b: Day): number => Math.round((Date.parse(`${b}T12:00Z`) - Date.parse(`${a}T12:00Z`)) / 86_400_000);

export interface Card {
  due: Day;
  /** How many times in a row it came back and was right. */
  step: number;
  /** Times it went wrong. */
  miss: number;
}
export interface Try {
  day: Day;
  /** When, in milliseconds: tells two tries apart when two machines are merged. */
  at: number;
  /** "s:<passage>:<n>" or "f:<structure>:<n>" */
  id: string;
  ok: boolean;
  hint?: true;
  /** Milliseconds from the sentence on screen to the first letter typed. */
  think?: number;
  topics?: Topic[];
}
/** What the learner wrote, to read again later. */
export interface Said {
  /** Their sentence as typed; empty = skipped. Not there on what was graded before 2026-12-25. */
  said?: string;
  /** The same sentence put right, when it was wrong and somebody could tell how. */
  fixed?: string;
}
/** What the learner wrote the first time, once the sentence was translated again. Not there when nobody kept it. */
export interface First extends Said {
  at: number;
  ok: boolean;
}
export interface Seen extends Said {
  day: Day;
  at: number;
  ok: boolean;
  first?: First;
}
/** As long as the answer box takes. */
const SAID_MAX = 400;
const said = (v: Record<string, unknown> | Said): Said => ({
  ...(typeof v.said === 'string' ? { said: v.said.slice(0, SAID_MAX) } : {}),
  ...(typeof v.fixed === 'string' && v.fixed ? { fixed: v.fixed.slice(0, 2 * SAID_MAX) } : {}),
});
/** The oldest writing known of a sentence: a skipped one ("") is none. */
export const firstOf = (s: Seen | undefined): First | undefined => s?.first ?? (s?.said ? { at: s.at, ok: s.ok, ...said(s) } : undefined);
const cleanFirst = (v: unknown): { first?: First } => (isObject(v) && typeof v.at === 'number' && v.said && typeof v.said === 'string' ? { first: { at: v.at, ok: v.ok === true, ...said(v) } } : {});
export interface Progress {
  cards: Record<string, Card>;
  /** Last day each sentence was graded, and whether it was right then. */
  seen: Record<string, Seen>;
  log: Try[];
}

/** Days until a card returns, by step. */
export const WAITS = [2, 5, 12, 30] as const;
const FRAME_LAST_WAIT = 45;
export const LOG_MAX = 3000;
/** A structure right in new sentences on this many later days is counted as usable. */
export const USABLE_STEP = 2;

export const emptyProgress = (): Progress => ({ cards: {}, seen: {}, log: [] });
const isDay = (v: unknown): v is Day => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const time = (v: unknown, day: Day): number => (typeof v === 'number' && v > 0 ? v : Date.parse(`${day}T00:00Z`));
export function cleanProgress(raw: unknown): Progress {
  const out = emptyProgress();
  if (!isObject(raw)) return out;
  if (isObject(raw.cards)) {
    for (const [id, c] of Object.entries(raw.cards)) {
      if (/^[sf]:/.test(id) && isObject(c) && isDay(c.due)) out.cards[id] = { due: c.due, step: Math.max(0, Number(c.step) || 0), miss: Math.max(0, Number(c.miss) || 0) };
    }
  }
  if (isObject(raw.seen)) for (const [id, s] of Object.entries(raw.seen)) if (isObject(s) && isDay(s.day)) out.seen[id] = { day: s.day, at: time(s.at, s.day), ok: s.ok === true, ...said(s), ...cleanFirst(s.first) };
  if (Array.isArray(raw.log)) {
    out.log = raw.log.flatMap((t, i): Try[] =>
      isObject(t) && isDay(t.day) && typeof t.id === 'string'
        ? [{ day: t.day, at: typeof t.at === 'number' ? t.at : time(0, t.day) + i, id: t.id, ok: t.ok === true, ...(t.hint ? { hint: true as const } : {}), ...(typeof t.think === 'number' ? { think: t.think } : {}), ...(Array.isArray(t.topics) ? { topics: t.topics.filter(isTopic) } : {}) }]
        : [],
    );
  }
  return out;
}
export const progress = stored('progress', cleanProgress);

export const frameOf = (id: string): string | null => /^f:([^:]+)/.exec(id)?.[1] ?? null;

/** What a sentence ended as. `mine`: the learner said it was right after all. */
export interface Outcome extends Said {
  id: string;
  ok: boolean;
  hint?: boolean;
  mine?: boolean;
  think?: number;
  topics?: Topic[];
  /** The structure a passage sentence is built on. */
  frame?: string;
}

function moved(card: Card | undefined, ok: boolean, day: Day, frame: boolean): Card | null {
  const miss = (card?.miss ?? 0) + (ok ? 0 : 1);
  if (!ok) return { due: addDays(day, frame ? 1 : WAITS[0]), step: 0, miss };
  if (!card) return frame ? { due: addDays(day, WAITS[0]), step: 0, miss } : null;
  if (card.due > day) return card; // practised before its day: nothing moves
  const step = card.step + 1;
  if (step < WAITS.length) return { due: addDays(day, WAITS[step]), step, miss };
  return frame ? { due: addDays(day, FRAME_LAST_WAIT), step: WAITS.length, miss } : null;
}

export function record(p: Progress, o: Outcome, day: Day, at = Date.now()): Progress {
  const cards = { ...p.cards };
  const put = (id: string, c: Card | null) => {
    if (c) cards[id] = c;
    else delete cards[id];
  };
  const own = frameOf(o.id);
  // right with the hint open: the same wait again, a step up is for remembering it alone
  const again = (c: Card): Card => (c.due > day ? c : { ...c, due: addDays(day, WAITS[0]) });
  if (own) {
    const c = cards[`f:${own}`];
    put(`f:${own}`, c && o.ok && o.hint ? again(c) : moved(c, o.ok, day, true));
  }
  else {
    // right, but with a hint or on the learner's word: once more, and one right answer then ends it
    const c = cards[o.id];
    if (o.ok && c && o.hint) put(o.id, again(c));
    else if (o.ok && !c && (o.hint || o.mine)) put(o.id, { due: addDays(day, WAITS[0]), step: WAITS.length - 1, miss: 0 });
    else put(o.id, moved(c, o.ok, day, false));
    if (o.frame && !cards[`f:${o.frame}`]) cards[`f:${o.frame}`] = { due: addDays(day, o.ok ? WAITS[0] : 1), step: 0, miss: 0 };
  }
  const entry: Try = { day, at, id: o.id, ok: o.ok, ...(o.hint ? { hint: true as const } : {}), ...(o.think !== undefined ? { think: o.think } : {}), ...(o.topics?.length && !o.mine ? { topics: o.topics } : {}) };
  const first = firstOf(p.seen[o.id]);
  return { cards, seen: { ...p.seen, [o.id]: { day, at, ok: o.ok, ...said(o), ...(first ? { first } : {}) } }, log: [...p.log, entry].slice(-LOG_MAX) };
}

export const dueIds = (p: Progress, day: Day): string[] =>
  Object.entries(p.cards)
    .filter(([, c]) => c.due <= day)
    .sort(([a, x], [b, y]) => x.due.localeCompare(y.due) || y.miss - x.miss || a.localeCompare(b))
    .map(([id]) => id);

/** The kinds of mistakes of the last eight weeks, most often first; one alone is no habit. */
export function habits(p: Progress, day: Day): { topic: Topic; n: number }[] {
  const from = addDays(day, -56);
  const n = new Map<Topic, number>();
  for (const t of p.log) if (t.day >= from) for (const k of new Set(t.topics)) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].map(([topic, count]) => ({ topic, n: count })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n);
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
export const THINK_MIN = 10;
/**
 * Seconds before typing starts, on the short sentences only (no hint, right). `before` is there once an earlier stretch has
 * enough sentences of its own to compare with.
 */
export function thinking(p: Progress, day: Day): { now: number; before?: number } | null {
  const usable = p.log.filter((t) => frameOf(t.id) && t.ok && !t.hint && t.think !== undefined && t.think <= 60_000);
  const from = addDays(day, -14);
  const recent = usable.filter((t) => t.day >= from).map((t) => t.think!);
  const old = usable.filter((t) => t.day < from).slice(-60).map((t) => t.think!);
  if (recent.length < THINK_MIN) return null;
  return { now: median(recent) / 1000, ...(old.length >= THINK_MIN ? { before: median(old) / 1000 } : {}) };
}
export const usableFrames = (p: Progress): string[] => Object.entries(p.cards).flatMap(([id, c]) => (id.startsWith('f:') && c.step >= USABLE_STEP ? [id.slice(2)] : []));
