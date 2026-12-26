// Which sentences a session has, and in what order.
import { FRAME_BY_ID, PASSAGES } from '../content';
import { ownTexts } from './ownText';
import { dayOf, dueIds, progress, record, type Day, type Progress, type Said } from './progress';
import { isObject, stored } from './store';
import type { Frame, Grade, Level, Passage, Sentence, Topic } from './types';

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

export interface Lesson {
  state: 'new' | 'half' | 'done';
  /** Sentences, how many were translated, how many of those were right the last time. */
  all: number;
  seen: number;
  ok: number;
  /** Sentences not translated yet. */
  left: string[];
  /** When one of its sentences was last graded. */
  at: number;
}
/** Where the learner stands in a passage. */
export function lesson(x: Passage, p: Progress): Lesson {
  const ids = sentenceIds(x);
  const met = ids.flatMap((id) => p.seen[id] ?? []);
  return { state: !met.length ? 'new' : met.length < ids.length ? 'half' : 'done', all: ids.length, seen: met.length, ok: met.filter((s) => s.ok).length, left: ids.filter((id) => !p.seen[id]), at: Math.max(0, ...met.map((s) => s.at)) };
}
export function levelLessons(level: Level, p: Progress): { all: number; done: number; half: number } {
  const states = PASSAGES.filter((x) => x.level === level).map((x) => lesson(x, p).state);
  return { all: states.length, done: states.filter((s) => s === 'done').length, half: states.filter((s) => s === 'half').length };
}

/**
 * The passage the learner is in: of the level, then of the harder levels, then of the easier ones. The one left halfway
 * last (the learner may have picked it) comes before the first one not begun.
 */
export function currentPassage(level: Level, p: Progress): Passage | null {
  const open = PASSAGES.map((x) => ({ x, ...lesson(x, p) })).filter((o) => o.left.length);
  const first = open.find((o) => o.x.level === level) ?? open.find((o) => o.x.level > level) ?? open[0];
  if (!first) return null;
  return open.filter((o) => o.x.level === first.x.level && o.state === 'half').sort((a, b) => b.at - a.at)[0]?.x ?? first.x;
}

/** Reviews in a day's session; more of them once they pile up. */
const REVIEW_MAX = 6;
const REVIEW_MANY = 10;
const REVIEW_PILE = 20;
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
  // sentences met for the first time today = not in here
  const before = new Set(p.log.filter((t) => t.day < day).map((t) => t.id));
  const reviewed = new Set(p.log.filter((t) => t.day === day && before.has(t.id)).map((t) => t.id)).size;
  // reviews take nothing from the day's new ones, until so many wait that new ones would only add to the pile
  const most = due.length + reviewed > REVIEW_PILE ? Math.ceil(perDay / 2) : perDay;
  const doneToday = new Set(p.log.filter((t) => t.day === day && t.id.startsWith('s:') && !before.has(t.id)).map((t) => t.id)).size;
  const need = more ? most : most - doneToday;
  let fresh: string[] = [];
  const left = passage ? sentenceIds(passage).filter((id) => !p.seen[id]) : [];
  // a story that ended today with at least half of the day's number done is a day's work: the next one is for tomorrow
  const enough = !!passage && left.length === sentenceIds(passage).length && doneToday * 2 >= most;
  if (passage && (more || (doneToday < most && !enough))) {
    // one sentence alone at the end of a passage is taken along
    fresh = left.length <= need + 1 ? left : left.slice(0, need);
    // only a sentence or so left of a story: the next one begins in the same session
    if (fresh.length * 2 < need) {
      const then = currentPassage(level, { ...p, seen: { ...p.seen, ...Object.fromEntries(fresh.map((id) => [id, { day, at: 0, ok: true }])) } });
      if (then && then.id !== passage.id) fresh = [...fresh, ...sentenceIds(then).filter((id) => !p.seen[id]).slice(0, need - fresh.length)];
    }
  }
  const inReview = new Set(review.map((id) => find(id)?.frame?.id));
  const frames = [...new Set(fresh.flatMap((id) => find(id)?.frame ?? []))].filter((f) => !inReview.has(f.id)).slice(0, SHORT_MAX);
  return { review, fresh, short: frames.map((f) => drillOf(f, p)), passage: fresh.length ? passage : null };
}

const HABIT_ROUND = 6;
const HABIT_LEAST = 4;
/**
 * Sentences to practise one kind of mistake on: the ones where the learner made it and which are not right since, latest
 * first, then the ones since written right and others already met where it is a common slip, seen longest ago first: so the
 * next round brings others. Only met ones, so no passage is spoiled. [] = too few.
 */
export function habitRound(p: Progress, topic: Topic): string[] {
  const own = [...new Set([...p.log].reverse().filter((t) => t.topics?.includes(topic)).map((t) => t.id))].filter((id) => p.seen[id]);
  const met = Object.keys(p.seen).filter((id) => find(id)?.sentence.slips.some((s) => s.topic === topic));
  const rest = [...own, ...met].sort((a, b) => p.seen[a].at - p.seen[b].at);
  const ids = [...new Set([...own.filter((id) => !p.seen[id].ok), ...rest])].filter((id) => find(id));
  return ids.length < HABIT_LEAST ? [] : ids.slice(0, HABIT_ROUND);
}

/** What happened to a sentence in the session: its FIRST grade counts. */
export interface Entry extends Said {
  ok: boolean;
  hint: boolean;
  misses: number;
  skipped?: boolean;
  mine?: boolean;
  /** Wrong at first, then put right by the learner before the answer was shown. */
  self?: boolean;
  think?: number;
  topics?: Topic[];
  /** When it was graded: it counts for that day, whenever the learner goes on. */
  at?: number;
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
  /** How many hints of the sentence on screen are open. */
  hints?: number;
  /** The first grade of the sentence on screen while the learner may still put it right alone: the answer was not shown yet. */
  open?: Grade;
  /** When it began. */
  at?: number;
  /** This is one sentence done once more, asked for in the middle of another session: that one, as it was left. */
  under?: Session;
}
function cleanSession(raw: unknown): Session | null {
  if (!isObject(raw) || !Array.isArray(raw.items) || !Array.isArray(raw.log)) return null;
  const items = raw.items.filter((x): x is string => typeof x === 'string');
  const i = Number(raw.i);
  if (!items.length || items.length !== raw.items.length || !(i >= 0 && i <= items.length) || items.some((id) => !find(id))) return null;
  const log = items.map((_, k) => (isObject((raw.log as unknown[])[k]) ? ((raw.log as unknown[])[k] as Entry) : null));
  const open = log[i] && isObject(raw.open) && Array.isArray(raw.open.segs) && Array.isArray(raw.open.mistakes) ? (raw.open as unknown as Grade) : undefined;
  const under = cleanSession(raw.under);
  return { title: String(raw.title ?? ''), back: String(raw.back ?? '#/'), items, i, log, open, text: typeof raw.text === 'string' ? raw.text : '', hints: Number(raw.hints) || 0, at: Number(raw.at) || 0, ...(under ? { under } : {}) };
}
export const session = stored<Session | null>('session', cleanSession);
/** Writes what the sentence on screen ended as and goes to the next one. */
export function leave(s: Session): void {
  const e = s.log[s.i];
  const f = find(s.items[s.i]);
  const at = e?.at ?? Date.now();
  if (e && f) progress.set(record(progress.get(), { id: f.id, ok: e.ok, hint: e.hint, mine: e.mine, think: e.think, topics: e.topics, said: e.said, fixed: e.fixed, frame: f.sentence.frame }, dayOf(at), at));
  session.set(s.under ?? { ...s, i: s.i + 1, text: '', hints: 0, open: undefined });
}
/** Back from a sentence done once more to where the session was; its grade counts, if there is one. */
export function resume(): void {
  const s = session.get();
  if (!s?.under) return;
  if (s.log[s.i]) leave(s);
  else session.set(s.under);
}
/**
 * Asks a sentence that stands in English already once more, then the session goes on where it was. What it ends as is one more
 * try at it; what this session counts stays the first grade.
 */
export function revisit(id: string): void {
  resume();
  const s = session.get();
  if (!s || !find(id)) return;
  // the answer of the one on screen was shown: it is done
  if (s.log[s.i] && !s.open) leave(s);
  session.set({ title: s.title, back: s.back, items: [id], i: 0, log: [null], text: '', at: Date.now(), under: session.get()! });
}
/**
 * A session left right after a sentence was graded: that grade counts, the learner saw the answer. One they may still put right
 * alone waits for them, unless this session `ends`. A sentence done once more does not wait: the session itself does.
 */
export function settleOpen(ends = false): void {
  resume();
  const s = session.get();
  if (s?.log[s.i] && (ends || !s.open)) leave(s);
}
/** A session somebody only looked into: nothing typed, nothing graded. */
export const untouched = (s: Session): boolean => s.i === 0 && !s.log[0] && !s.hints && !s.text.trim();
export function startSession(title: string, back: string, items: string[]): void {
  settleOpen(true);
  session.set({ title, back, items: [...new Set(items)], i: 0, log: items.map(() => null), text: '', at: Date.now() });
}

/** Opens a passage where the learner left it, with what was already typed; a finished one starts over. */
export function startLesson(x: Passage, over = false): void {
  const back = `#/bai/${x.id}`;
  settleOpen(over || session.get()?.back !== back);
  const open = session.get();
  const { left } = lesson(x, progress.get());
  if (!over && left.length && open?.back === back && open.items.slice(open.i).join() === left.join()) return;
  startSession(x.title, back, over || !left.length ? sentenceIds(x) : left);
}
