// Which sentences a session has, and in what order.
import { FRAME_BY_ID, PASSAGES } from '../content';
import { ownTexts } from './ownText';
import { dayOf, dueIds, type Day, type Progress } from './progress';
import { isObject, stored } from './store';
import type { Frame, Level, Passage, Sentence, Topic } from './types';

export interface Found {
  id: string;
  sentence: Sentence;
  /** A sentence of a passage. */
  passage?: Passage;
  index: number;
  frame?: Frame;
  /** One of a structure's short sentences. */
  short: boolean;
}

export const allPassages = (): readonly Passage[] => [...PASSAGES, ...ownTexts.get()];
export const passageById = (id: string): Passage | undefined => allPassages().find((p) => p.id === id);

export function find(id: string): Found | null {
  const [kind, name, n] = id.split(':');
  const index = Number(n);
  if (kind === 's') {
    const passage = passageById(name);
    const sentence = passage?.sentences[index];
    return passage && sentence ? { id, sentence, passage, index, short: false, frame: sentence.frame ? FRAME_BY_ID.get(sentence.frame) : undefined } : null;
  }
  const frame = FRAME_BY_ID.get(name);
  const d = frame?.drills[index];
  if (kind !== 'f' || !frame || !d) return null;
  return { id, index, frame, short: true, sentence: { ...d, slips: [], frame: frame.id, hints: [`Dùng mẫu nghĩa là “${frame.vi}”.`, `*${frame.en}*`] } };
}

export const sentenceIds = (p: Passage): string[] => p.sentences.map((_, i) => `s:${p.id}:${i}`);
/** The short sentence of a structure seen longest ago (never seen first). */
export function drillOf(frame: Frame, p: Progress): string {
  const ids = frame.drills.map((_, i) => `f:${frame.id}:${i}`);
  return ids.reduce((a, b) => ((p.seen[b]?.day ?? '') < (p.seen[a]?.day ?? '') ? b : a));
}

export const seenCount = (passage: Passage, p: Progress): number => sentenceIds(passage).filter((id) => p.seen[id]).length;
/** The passage the learner is in: the first unfinished one of the level, then of the harder levels, then of the easier ones. */
export function currentPassage(level: Level, p: Progress): Passage | null {
  const open = PASSAGES.filter((x) => seenCount(x, p) < x.sentences.length);
  return open.find((x) => x.level === level) ?? open.find((x) => x.level > level) ?? open[0] ?? null;
}

/** Reviews in a day's session; more of them once they pile up. */
const REVIEW_MAX = 6;
const REVIEW_MANY = 10;
const SHORT_MAX = 3;
/** Card ids as sentences to show; cards of a text that is gone are left out. */
export const cardsToItems = (cards: string[], p: Progress): string[] =>
  cards.flatMap((id) => {
    const item = id.startsWith('f:') ? FRAME_BY_ID.get(id.slice(2)) && drillOf(FRAME_BY_ID.get(id.slice(2))!, p) : id;
    return item && find(item) ? [item] : [];
  });

export interface DayPlan {
  review: string[];
  fresh: string[];
  /** Short sentences on the structures of the new ones. */
  short: string[];
  passage: Passage | null;
}
export function dayPlan(level: Level, perDay: number, p: Progress, day: Day = dayOf(), more = false): DayPlan {
  const due = cardsToItems(dueIds(p, day), p);
  const review = due.slice(0, due.length > REVIEW_MANY ? REVIEW_MANY : REVIEW_MAX);
  const passage = currentPassage(level, p);
  // sentences met for the first time today; reviews take nothing from the day's new ones
  const before = new Set(p.log.filter((t) => t.day < day).map((t) => t.id));
  const doneToday = new Set(p.log.filter((t) => t.day === day && t.id.startsWith('s:') && !before.has(t.id)).map((t) => t.id)).size;
  let fresh: string[] = [];
  if (passage && (more || doneToday < perDay)) {
    const left = sentenceIds(passage).filter((id) => !p.seen[id]);
    // one sentence alone at the end of a passage is taken along
    fresh = left.length <= perDay + 1 ? left : left.slice(0, perDay);
  }
  const inReview = new Set(review.map((id) => find(id)?.frame?.id));
  const frames = [...new Set(fresh.flatMap((id) => find(id)?.frame ?? []))].filter((f) => !inReview.has(f.id)).slice(0, SHORT_MAX);
  return { review, fresh, short: frames.map((f) => drillOf(f, p)), passage: fresh.length ? passage : null };
}

/** What happened to a sentence in the session: its FIRST grade counts. */
export interface Entry {
  ok: boolean;
  hint: boolean;
  misses: number;
  skipped?: boolean;
  mine?: boolean;
  think?: number;
  topics?: Topic[];
}
export interface Session {
  title: string;
  /** Where "Xong" and "Thoát" lead. */
  back: string;
  items: string[];
  i: number;
  log: (Entry | null)[];
  /** What is typed so far. */
  text: string;
}
export const session = stored<Session | null>('session', (raw) => {
  if (!isObject(raw) || !Array.isArray(raw.items) || !Array.isArray(raw.log)) return null;
  const items = raw.items.filter((x): x is string => typeof x === 'string');
  const i = Number(raw.i);
  if (!items.length || items.length !== raw.items.length || !(i >= 0 && i <= items.length) || items.some((id) => !find(id))) return null;
  return { title: String(raw.title ?? ''), back: String(raw.back ?? '#/'), items, i, log: items.map((_, k) => (isObject((raw.log as unknown[])[k]) ? ((raw.log as unknown[])[k] as Entry) : null)), text: typeof raw.text === 'string' ? raw.text : '' };
});
export function startSession(title: string, back: string, items: string[]): void {
  session.set({ title, back, items: [...new Set(items)], i: 0, log: items.map(() => null), text: '' });
}

