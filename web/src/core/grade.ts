// Grading without any AI: the accepted answers of a sentence, then the mistakes learners often make in it, then "not sure".
import { expand } from './pattern';
import { keysOf, readings, splitWords, type Word } from './normalize';
import { TOPICS, type Grade, type Mistake, type Seg, type Sentence, type Slip, type Topic } from './types';

export type Gradable = Pick<Sentence, 'model' | 'also'> & Partial<Pick<Sentence, 'slips'>>;

const answersOf = new WeakMap<Gradable, string[]>();
export function answers(s: Gradable): string[] {
  let list = answersOf.get(s);
  if (!list) answersOf.set(s, (list = [...new Set([s.model, ...s.also].flatMap(expand))]));
  return list;
}
const keySets = new WeakMap<Gradable, Set<string>>();
function accepted(s: Gradable): Set<string> {
  let set = keySets.get(s);
  if (!set) keySets.set(s, (set = new Set(answers(s).flatMap((a) => keysOf(a, true)))));
  return set;
}
export const isRight = (s: Gradable, text: string): boolean => keysOf(text).some((k) => accepted(s).has(k));
export const sameWords = (a: string, b: string): boolean => {
  const kb = new Set(keysOf(b));
  return keysOf(a).some((k) => kb.has(k));
};

/** Typed without its marks (cafe, Da Lat) a word is the same word. */
export const bare = (w: string): string => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[’‘]/g, "'").replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, '');
const tail = (w: string): string => /[^A-Za-z0-9'’"“”)]+$/.exec(w)?.[0] ?? '';

/** Joins neighbours of a kind, so "a wrong, b wrong" is one mark. */
function join(raw: Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const s of raw) {
    const last = out[out.length - 1];
    if (last && 'same' in s && 'same' in last) last.same += ` ${s.same}`;
    else if (last && 'wrong' in s && 'wrong' in last) {
      last.wrong = `${last.wrong} ${s.wrong}`.trim();
      last.right = `${last.right} ${s.right}`.trim();
    } else out.push({ ...s });
  }
  return out;
}

/** What changed between the learner's sentence and a right one, word by word. */
export function diffWords(typed: string, right: string): Seg[] {
  const a = splitWords(typed);
  const b = splitWords(right);
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = bare(a[i]) === bare(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: Seg[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && bare(a[i]) === bare(b[j])) {
      out.push({ same: b[j] });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) out.push({ wrong: a[i++], right: '' });
    else out.push({ wrong: '', right: b[j++] });
  }
  return join(out);
}
/** Words at either end of a correction that were right already are not struck out: "If we borrowed" only lacks "had". */
function trimmed(segs: Seg[]): Seg[] {
  return join(segs.flatMap((s): Seg[] => {
    if ('same' in s) return [s];
    const a = splitWords(s.wrong);
    const b = splitWords(s.right);
    const alike = (x?: string, y?: string) => !!x && !!y && !!bare(x) && bare(x) === bare(y);
    let head = 0;
    while (alike(a[head], b[head])) head++;
    let end = 0;
    while (end < Math.min(a.length, b.length) - head && alike(a[a.length - 1 - end], b[b.length - 1 - end])) end++;
    const part = (from: number, to: number): Seg[] => (to > from ? [{ same: b.slice(from, to).join(' ') }] : []);
    return [...part(0, head), { wrong: a.slice(head, a.length - end).join(' '), right: b.slice(head, b.length - end).join(' ') }, ...part(b.length - end, b.length)].filter((x) => 'same' in x || x.wrong || x.right);
  }));
}
export const rightText = (segs: readonly Seg[]): string => segs.map((s) => ('same' in s ? s.same : s.right)).filter(Boolean).join(' ');

/** How many words apart, small sentences: rows of the usual edit distance. */
function distance(a: string[], b: string[]): number {
  let row = b.map((_, j) => j + 1);
  row.unshift(0);
  a.forEach((w, i) => {
    const next = [i + 1];
    b.forEach((v, j) => next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (w === v ? 0 : 1))));
    row = next;
  });
  return row[b.length];
}
/** The accepted answer nearest to what was typed. */
export function nearest(s: Gradable, text: string): string {
  const typed = splitWords(text).map(bare);
  let best = s.model;
  let least = Infinity;
  const known = new Map<string, string>(); // the same few words make up thousands of answers
  const word = (w: string): string => known.get(w) ?? (known.set(w, bare(w)), known.get(w)!);
  for (const a of answers(s)) {
    const words = splitWords(a);
    if (Math.abs(words.length - typed.length) >= least) continue;
    const d = distance(typed, words.map(word));
    if (d < least) [best, least] = [a, d];
  }
  return best;
}

interface Hit {
  from: number;
  to: number;
  slip: Slip;
}
function find(words: readonly Word[], slip: Slip): Hit | null {
  let best: Hit | null = null;
  for (const p of expand(slip.wrong)) {
    const w = readings(p, true)[0].map((x) => x.w);
    if (!w.length) continue;
    for (let i = 0; i + w.length <= words.length; i++) {
      if (w.every((x, k) => words[i + k].w === x) && (!best || w.length > best.to - best.from)) best = { from: i, to: i + w.length, slip };
    }
  }
  return best;
}

/** A correction may begin or end with words the learner has right beside the mistake ("too" + "lazy to" → "too lazy to"): they are part of it, not said twice. */
function widen(hits: Hit[], words: readonly Word[]): void {
  hits.forEach((h, n) => {
    const right = readings(h.slip.right, true)[0].map((x) => x.w);
    const same = (at: number, from: number, count: number) => right.slice(from, from + count).every((x, i) => words[at + i].w === x);
    const before = Math.min(h.from - (hits[n - 1]?.to ?? 0), right.length);
    const after = Math.min((hits[n + 1]?.from ?? words.length) - h.to, right.length);
    if (right[0] !== words[h.from].w) for (let k = before; k > 0; k--) if (same(h.from - k, 0, k)) { h.from -= k; break; }
    if (right[right.length - 1] !== words[h.to - 1].w) for (let k = after; k > 0; k--) if (same(h.to, right.length - k, k)) { h.to += k; break; }
  });
}

export const countText = (n: number): string => (n === 1 ? 'Sai 1 chỗ' : `Sai ${n} chỗ`);

/** The known mistakes in a text; `whole` = putting them right gives an accepted answer. */
function slipsIn(s: Gradable, text: string): { segs: Seg[]; mistakes: Mistake[]; whole: boolean } | null {
  const tokens = splitWords(text);
  let best: { segs: Seg[]; mistakes: Mistake[]; whole: boolean } | null = null;
  for (const words of readings(text)) {
    const hits: Hit[] = [];
    for (const slip of s.slips ?? []) {
      const h = find(words, slip);
      if (h && !hits.some((o) => h.from < o.to && o.from < h.to)) hits.push(h);
    }
    if (!hits.length) continue;
    hits.sort((a, b) => a.from - b.from);
    widen(hits, words);
    const segs: Seg[] = [];
    const fixed: string[] = [];
    let w = 0;
    let t = 0;
    for (const h of hits) {
      const a = words[h.from].at;
      const b = words[h.to - 1].at;
      if (a > t) segs.push({ same: tokens.slice(t, a).join(' ') });
      const typed = tokens.slice(a, b + 1).join(' ');
      const end = tail(typed);
      const cap = /^[A-Z]/.test(typed) && a === 0;
      const right = cap ? h.slip.right.charAt(0).toUpperCase() + h.slip.right.slice(1) : h.slip.right;
      segs.push({ wrong: end ? typed.slice(0, -end.length) : typed, right: right + end });
      t = b + 1;
      fixed.push(...words.slice(w, h.from).map((x) => x.w), ...readings(h.slip.right, true)[0].map((x) => x.w));
      w = h.to;
    }
    if (t < tokens.length) segs.push({ same: tokens.slice(t).join(' ') });
    fixed.push(...words.slice(w).map((x) => x.w));
    const whole = accepted(s).has(fixed.join(' '));
    const mistakes = hits.map((h) => ({ topic: h.slip.topic, why: h.slip.why }));
    if (!best || (whole && !best.whole) || (whole === best.whole && mistakes.length > best.mistakes.length)) best = { segs, mistakes, whole };
  }
  return best;
}

/** Not a try at the sentence at all: keys hit at random, or one word where a sentence is due. */
function nonsense(s: Gradable, text: string): boolean {
  if (splitWords(s.model).length < 3) return false;
  const words = keysOf(text).flatMap((k) => k.split(' '));
  if (new Set(splitWords(text)).size < 2) return true;
  const known = new Set([...accepted(s)].flatMap((k) => k.split(' ')));
  return !words.some((w) => known.has(w));
}

/** `sure`: nothing an AI could add. */
export function gradeLocally(s: Gradable, text: string): Grade & { sure: boolean } {
  const typed = text.trim().replace(/\s+/g, ' ');
  if (isRight(s, typed)) return { verdict: 'ok', head: 'Đúng', segs: [{ same: typed }], mistakes: [], sure: true };
  if (nonsense(s, typed)) return { verdict: 'bad', head: 'Chưa ra câu dịch', sub: 'Bạn xem câu mẫu rồi dịch lại nha.', segs: [{ wrong: typed, right: s.model }], mistakes: [], sure: true };
  const known = slipsIn(s, typed);
  if (known) {
    const n = known.mistakes.length;
    return {
      verdict: 'bad',
      head: known.whole ? `Đúng ý, ${countText(n).toLowerCase()}` : `Có ít nhất ${n} chỗ sai`,
      ...(known.whole ? {} : { sub: 'Phần còn lại app chưa chắc. Bạn so thêm với câu mẫu nha.' }),
      segs: trimmed(known.segs),
      mistakes: known.mistakes,
      sure: known.whole,
    };
  }
  return {
    verdict: 'unsure',
    head: 'App chưa chắc câu này đúng hay sai',
    sub: 'Đây là câu đúng gần với câu của bạn nhất. Bạn so rồi tự chấm nha.',
    segs: diffWords(typed, nearest(s, typed)),
    mistakes: [],
    sure: false,
  };
}

export const topicKind = (t: Topic): string => TOPICS[t].kind;
