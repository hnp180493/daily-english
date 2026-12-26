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
/** The opening people leave out when they talk: "Hungry?", "Want some coffee?", "Been waiting long?". Not "did": the past would go with it. */
const OPENING = /(^|[.!?]["”]?\s+)(["“]?)(?:are|do|have) you (?=[^.!?]*\?)/gi;
/** A sentence with one or more of its openings left out; nothing when it has none. */
export function shortened(text: string): string[] {
  const n = Math.min(3, [...text.matchAll(OPENING)].length);
  return Array.from({ length: 2 ** n - 1 }, (_, k) => {
    let i = 0;
    return text.replace(OPENING, (all: string, stop: string, quote: string) => ((k + 1) >> i++) & 1 ? stop + quote : all);
  });
}
const keySets = new WeakMap<Gradable, Set<string>>();
function accepted(s: Gradable): Set<string> {
  let set = keySets.get(s);
  if (!set) keySets.set(s, (set = new Set(answers(s).flatMap((a) => [a, ...shortened(a)]).flatMap((a) => keysOf(a, true)))));
  return set;
}
/** Written with these very words: "it is" is not "it's" where "it has" is meant. */
export const samePlain = (typed: string, right: string): boolean => {
  const kr = new Set(keysOf(right, true));
  return keysOf(typed).some((k) => kr.has(k));
};
export const isRight = (s: Gradable, text: string): boolean => keysOf(text).some((k) => accepted(s).has(k));
export const sameWords = (a: string, b: string): boolean => {
  const kb = new Set(keysOf(b));
  return keysOf(a).some((k) => kb.has(k));
};

/** Typed without its marks (cafe, Da Lat) a word is the same word. */
export const bare = (w: string): string => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[’‘]/g, "'").replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, '');
const tail = (w: string): string => /[^\p{L}\p{M}\p{N}'’"“”)]+$/u.exec(w)?.[0] ?? '';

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
/** "tonight,I" and "yet ?" as anybody else would write them. */
export const tidy = (s: string): string => s.replace(/\s+([.,!?;:]+)(?=\s|$)/g, '$1').replace(/([a-z][,!?;])(?=[a-z])/gi, '$1 ');
/** "o clock", "part time": only the space is different. */
const oneWord = (a: string, b: string): boolean => /\s/.test(a) !== /\s/.test(b) && a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
export function diffWords(typed: string, right: string): Seg[] {
  const a = splitWords(tidy(typed));
  const b = splitWords(tidy(right));
  const eq = a.map((x) => b.map((y) => bare(x) === bare(y) || sameWords(x, y)));
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = eq[i][j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: Seg[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && eq[i][j]) {
      out.push({ same: b[j] });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) out.push({ wrong: a[i++], right: '' });
    else out.push({ wrong: '', right: b[j++] });
  }
  // "dont", "I am", "40": the same words, only written another way
  return join(join(out).map((s): Seg => ('wrong' in s && s.wrong && s.right && (sameWords(s.wrong, s.right) || oneWord(s.wrong, s.right)) ? { same: s.right } : s)));
}

/**
 * The marked sentence made of the given corrections and nothing else, each one place, in whatever order they came: `order` says
 * which correction each place is. null when they do not lead from the one sentence to the other.
 */
export function byRows(typed: string, right: string, rows: readonly { wrong: string; right: string }[]): { segs: Seg[]; order: number[] } | null {
  const a = splitWords(tidy(typed));
  const b = splitWords(tidy(right));
  const [ka, kb] = [a.map(bare), b.map(bare)];
  const r = rows.map((x) => [splitWords(tidy(x.wrong)).map(bare).filter(Boolean), splitWords(tidy(x.right)).map(bare).filter(Boolean)] as const);
  const dead = new Set<string>();
  const at = (list: string[], from: number, part: readonly string[]) => part.every((w, k) => list[from + k] === w);
  type Step = { same: string } | { row: number; i: number; j: number };
  const walk = (i: number, j: number, used: number): Step[] | null => {
    if (i === a.length && j === b.length) return used === (1 << r.length) - 1 ? [] : null;
    const key = `${i},${j},${used}`;
    if (dead.has(key)) return null;
    for (let k = 0; k < r.length; k++) {
      const [w, c] = r[k];
      if (used & (1 << k) || (!w.length && !c.length) || !at(ka, i, w) || !at(kb, j, c)) continue;
      const rest = walk(i + w.length, j + c.length, used | (1 << k));
      if (rest) return [{ row: k, i, j }, ...rest];
    }
    for (const [n, m] of [[1, 1], [1, 2], [2, 1]]) {
      if (i + n > a.length || j + m > b.length) continue;
      if (n === m ? ka[i] !== kb[j] && !sameWords(a[i], b[j]) : !sameWords(a.slice(i, i + n).join(' '), b.slice(j, j + m).join(' '))) continue;
      const rest = walk(i + n, j + m, used);
      if (rest) return [{ same: b.slice(j, j + m).join(' ') }, ...rest];
    }
    dead.add(key);
    return null;
  };
  const steps = walk(0, 0, 0);
  if (!steps) return null;
  const segs: Seg[] = [];
  const order: number[] = [];
  const same = (t: string) => {
    const last = segs[segs.length - 1];
    if (!t) return;
    if (last && 'same' in last) last.same += ` ${t}`;
    else segs.push({ same: t });
  };
  for (const s of steps) {
    if ('same' in s) {
      same(s.same);
      continue;
    }
    const [w, c] = r[s.row];
    // words a correction repeats at its ends ("wake up" → "woke up") are not struck out
    let head = 0;
    while (head < w.length && head < c.length && w[head] === c[head]) head++;
    let end = 0;
    while (end < Math.min(w.length, c.length) - head && w[w.length - 1 - end] === c[c.length - 1 - end]) end++;
    same(b.slice(s.j, s.j + head).join(' '));
    segs.push({ wrong: a.slice(s.i + head, s.i + w.length - end).join(' '), right: b.slice(s.j + head, s.j + c.length - end).join(' ') });
    order.push(s.row);
    same(b.slice(s.j + c.length - end, s.j + c.length).join(' '));
  }
  return { segs, order };
}
/** Right words between two changes of one correction, at most: "do we eat" → "are we eating". */
const BETWEEN = 3;
/**
 * When the corrections do not explain every change: those that have their place in the marked sentence are one place each
 * ("two version" → "the two versions"), not one for every word in them. The other changes stay as they are.
 */
export function gather(segs: readonly Seg[], rows: readonly { wrong: string; right: string }[]): Seg[] {
  interface Word { a: string; b: string; same: boolean; seg: number; by: number }
  const all = segs.flatMap((s, seg): Word[] => ('same' in s ? splitWords(s.same).map((w) => ({ a: w, b: w, same: true, seg, by: -1 })) : [...splitWords(s.wrong).map((w) => ({ a: w, b: '', same: false, seg, by: -1 })), ...splitWords(s.right).map((w) => ({ a: '', b: w, same: false, seg, by: -1 }))]));
  const plain = (list: readonly string[]) => list.map(bare).filter(Boolean).join(' ');
  const place = (w: string, c: string): readonly [number, number] | null => {
    for (let i = 0; i < all.length; i++) {
      for (let k = i; k < all.length && all[k].by < 0; k++) {
        const part = all.slice(i, k + 1);
        if (plain(part.map((x) => x.a)) !== w || plain(part.map((x) => x.b)) !== c) continue;
        // it begins and ends with a change: words it repeats beside them are not struck out
        let [from, to] = [i, k];
        while (all[from].same) from++;
        while (all[to].same) to--;
        // a change is taken whole ("go to" → "went", never "go" → nothing), and one with much between its ends is no one place
        const cut = [[from, from - 1], [to, to + 1]].some(([x, y]) => all[y]?.seg === all[x].seg);
        const inside = all.slice(from, to + 1).filter((x) => x.same).map((x) => x.seg);
        if (!cut && inside.every((x) => inside.filter((y) => y === x).length <= BETWEEN)) return [from, to];
      }
    }
    return null;
  };
  // the smallest first: a line about the whole sentence does not swallow the others
  const list = rows.map((x, by) => ({ by, w: plain(splitWords(tidy(x.wrong))), c: plain(splitWords(tidy(x.right))) })).filter((x) => x.w !== x.c).sort((x, y) => x.w.length + x.c.length - y.w.length - y.c.length);
  for (const { by, w, c } of list) {
    const at = place(w, c);
    if (at) for (let y = at[0]; y <= at[1]; y++) all[y].by = by;
  }
  const out: Seg[] = [];
  const text = (part: readonly string[]) => part.filter(Boolean).join(' ');
  for (let i = 0; i < all.length; ) {
    const { by, seg } = all[i];
    let k = i;
    while (k < all.length && all[k].by === by && (by >= 0 || all[k].seg === seg)) k++;
    const part = all.slice(i, k);
    out.push(by < 0 && all[i].same ? { same: text(part.map((x) => x.b)) } : { wrong: text(part.map((x) => x.a)), right: text(part.map((x) => x.b)), ...(by < 0 ? {} : { by }) });
    i = k;
  }
  return out;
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
const INSIDE = new Set('know think idea wonder wondering sure remember tell ask asked asking show see guess'.split(' '));
function find(words: readonly Word[], slip: Slip, tokens: readonly string[]): Hit | null {
  // "Do you know what time it is?" is right: a question inside a sentence keeps the plain order
  const inside = (i: number) => {
    for (let k = i - 1; k >= 0 && !(words[k].at < words[i].at && /[.?!]["”’)]*$/.test(tokens[words[k].at])); k--) if (INSIDE.has(words[k].w)) return true;
    return false;
  };
  // and a question that is quoted keeps its own: I asked, "Why is it so short?"
  const quoted = (i: number) => /^(why|where|what|how|when|who)\b/.test(slip.right) && /^["“]/.test(tokens[words[i].at]);
  let best: Hit | null = null;
  for (const p of expand(slip.wrong)) {
    const w = readings(p, true)[0].map((x) => x.w);
    if (!w.length) continue;
    for (let i = 0; i + w.length <= words.length; i++) {
      if ((slip.topic === 'cau-hoi' && inside(i)) || (slip.topic === 'trat-tu' && quoted(i))) continue;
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
  // "there's" is "there is" here: a mistake is never found in a way of reading the learner did not mean
  for (const words of readings(text, true)) {
    const hits: Hit[] = [];
    for (const slip of s.slips ?? []) {
      const h = find(words, slip, tokens);
      if (!h) continue;
      const [a, b] = [words[h.from].at, words[h.to - 1].at];
      if (hits.some((o) => a <= words[o.to - 1].at && words[o.from].at <= b)) continue;
      if (!sameWords(tokens.slice(a, b + 1).join(' '), slip.right)) hits.push(h);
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
      const lead = /^["“(]+/.exec(typed)?.[0] ?? '';
      const cap = /^["“(]*[A-Z]/.test(typed) && (a === 0 || !!lead || /[.?!]["”’)]*$/.test(tokens[a - 1]));
      // "I'm" is one token of two words: the one that is right stays
      const rest = (from: number, to: number) => words.slice(from, to).filter((x) => x.at === a || x.at === b).map((x) => (x.w === 'i' ? 'I' : x.w));
      const put = [...rest(w, h.from), h.slip.right, ...rest(h.to, words.length)].join(' ');
      const right = cap ? put.charAt(0).toUpperCase() + put.slice(1) : put;
      segs.push({ wrong: end ? typed.slice(0, -end.length) : typed, right: lead + right + end });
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
      head: known.whole ? `${known.mistakes.some((m) => m.topic === 'sai-nghia' || m.topic === 'thieu-y') ? 'Chưa đúng ý' : 'Đúng ý'}, ${countText(n).toLowerCase()}` : `Có ít nhất ${n} chỗ sai`,
      ...(known.whole ? {} : { sub: 'Phần còn lại app chưa chắc. Bạn so thêm với câu mẫu nha.' }),
      segs: trimmed(known.segs),
      mistakes: known.mistakes,
      paired: true,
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
