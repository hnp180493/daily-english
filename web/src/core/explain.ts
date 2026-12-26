// Turning a grade into what the learner reads: every correction with its own reason, and the taught structure found again
// inside a sentence. Tested in explain.test.ts.
import { bare } from './grade';
import type { Grade, Mistake, Seg, Topic } from './types';

const words = (s: string): string[] => s.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z0-9']+/g) ?? [];
/** The English in an explanation: what stands between stars. */
const quoted = (why: string): string[] => why.split('*').filter((_, i) => i % 2).flatMap(words);

export interface Point {
  wrong: string;
  right: string;
  reasons: Mistake[];
}
/** The corrections in the order of the sentence, each with the reasons that speak about it, and the reasons about none of them. */
export function points(g: Pick<Grade, 'segs' | 'mistakes' | 'paired'>): { points: Point[]; rest: Mistake[] } {
  const list = g.segs.filter((s): s is Extract<Seg, { wrong: string }> => 'wrong' in s).map((s): Point => ({ wrong: s.wrong.replace(/[.,!?]+$/, ''), right: s.right.replace(/[.,!?]+$/, ''), reasons: [] }));
  if (g.paired && list.length === g.mistakes.length) return { points: list.map((p, i) => ({ ...p, reasons: [g.mistakes[i]] })), rest: [] };
  const known = new Map<Mistake, Point>();
  let n = 0;
  for (const s of g.segs) {
    if ('same' in s) continue;
    const p = list[n++];
    const m = s.by === undefined ? undefined : g.mistakes[s.by];
    if (!m) continue;
    p.reasons.push(m);
    known.set(m, p);
  }
  const left: Mistake[] = [];
  const near = (p: Point, said: string[]) => {
    // what the correction changes, not the words it has on both sides
    const [a, b] = [words(p.wrong), words(p.right)];
    const [w, r] = [new Set(a.filter((x) => !b.includes(x))), new Set(b.filter((x) => !a.includes(x)))];
    if (!w.size && !r.size) a.forEach((x) => w.add(x));
    return said.reduce((n, x) => n + (w.has(x) ? 2 : 0) + (r.has(x) ? 2 : 0), 0);
  };
  for (const m of g.mistakes) {
    if (known.has(m)) continue;
    const said = [...new Set([...quoted(m.why), ...words(`${m.wrong ?? ''} ${m.right ?? ''}`)])];
    const best = list.map((p) => ({ p, n: near(p, said) - p.reasons.length })).sort((a, b) => b.n - a.n)[0];
    if (best && best.n > 0) best.p.reasons.push(m);
    else left.push(m);
  }
  // a reason that names no word belongs to the next correction still without one
  const rest: Mistake[] = [];
  for (const m of left) {
    const p = list.find((x) => !x.reasons.length);
    if (p) p.reasons.push(m);
    else rest.push(m);
  }
  // every correction has its reason: one more of the same kind of remark ("phải dùng thì quá khứ") only repeats
  const about = (m: Mistake) => ['sai-nghia', 'thieu-y', 'tung-chu', 'trat-tu'].includes(m.topic);
  for (const p of list) p.reasons = p.reasons.slice(0, 2);
  return { points: list, rest: list.length ? rest.filter(about) : rest };
}

const MANY = 5;
/**
 * "Đúng ý, sai 3 chỗ" with the number of places marked in the sentence, so what is said and what is seen agree. Many of them, and
 * not every one with a reason: the AI wrote part of the sentence anew, and its changes are not so many mistakes.
 */
export function headOf(g: Pick<Grade, 'head' | 'segs' | 'mistakes' | 'paired'>): string {
  const list = points(g).points;
  if (!list.length || !/^(Đúng ý, sai|Chưa đúng ý, sai|Sai) \d+ chỗ$/.test(g.head)) return g.head;
  return g.head.replace(/\d+/, list.length >= MANY && list.some((p) => !p.reasons.length) ? 'nhiều' : String(list.length));
}

/** A place to put right, told without what belongs there. */
export interface Spot {
  /** The learner's words; '' = a word is missing here. */
  wrong: string;
  /** The word before it, to say where a missing one goes; '' = the sentence begins with it. */
  after: string;
  /** The same words stand elsewhere in the sentence too: `after` says which are meant. */
  twice?: boolean;
  /** What kind of mistake it is; not there while the AI has not said yet. */
  topic?: Topic;
}
export function spots(g: Pick<Grade, 'segs' | 'mistakes' | 'paired'>): Spot[] {
  const list = points(g).points;
  const typed = ` ${g.segs.flatMap((s) => words('same' in s ? s.same : s.wrong)).join(' ')} `;
  let n = 0;
  let before = '';
  return g.segs.flatMap((s): Spot[] => {
    const after = (before.split(' ').pop() ?? '').replace(/^["“(]+|[.,!?;:"”)]+$/g, '');
    before = ('same' in s ? s.same : s.wrong) || before;
    if ('same' in s) return [];
    const p = list[n++];
    const twice = !!p.wrong && !!after && typed.split(` ${words(p.wrong).join(' ')} `).length > 2;
    return [{ wrong: p.wrong, after, topic: p.reasons[0]?.topic, ...(twice ? { twice } : {}) }];
  });
}

const FIX_MOST = 3;
/** How much of what was typed can stay as it is, in words. */
export function kept(g: Pick<Grade, 'segs'>): { kept: number; all: number } {
  const count = (t: string) => t.split(/\s+/).filter(Boolean).length;
  return g.segs.reduce((n, s) => ('same' in s ? { kept: n.kept + count(s.same), all: n.all + count(s.same) } : { ...n, all: n.all + count(s.wrong) }), { kept: 0, all: 0 });
}
/** How many of the learner's words are of use: those, and the ones a correction has again ("two version" → "the two versions"). */
export function usable(g: Pick<Grade, 'segs'>): number {
  return g.segs.reduce((n, s) => {
    if ('same' in s) return n;
    const there = s.right.split(/\s+/).map(bare);
    return n + s.wrong.split(/\s+/).map(bare).filter((w) => w && there.includes(w) && there.splice(there.indexOf(w), 1)).length;
  }, kept(g).kept);
}
/** Where the first of the places is in what was typed: behind the wrong word, or where the missing one goes. */
export function caretOf(typed: string, segs: readonly Seg[]): number {
  const upTo = segs.slice(0, segs.findIndex((s) => 'wrong' in s) + 1).flatMap((s) => ('same' in s ? s.same : s.wrong).split(/\s+/).filter(Boolean));
  if (!upTo.length) return 0;
  // what is right is written there as in the correction ("I'm" for "I am"): the word itself is looked for, nearest to its place
  const all = [...typed.matchAll(/\S+/g)];
  const n = upTo.length - 1;
  const off = (k: number) => (bare(all[k][0]) === bare(upTo[n]) ? Math.abs(k - n) : Infinity);
  const best = all.reduce((a, _, k) => (off(k) < off(a) ? k : a), Math.min(n, all.length - 1));
  return all[best].index + all[best][0].replace(/[.,!?;:"”)]+$/, '').length;
}
/** Whether the learner can put it right alone: a few places in a sentence that stands. One that is mostly wrong needs the answer. */
export function fixable(g: Grade): boolean {
  // neighbours are one place: the AI may tell them apart only at the end of its answer
  const n = g.segs.filter((s, i) => 'wrong' in s && !(i && 'wrong' in g.segs[i - 1])).length;
  const k = kept(g);
  return g.verdict === 'bad' && n > 0 && n <= FIX_MOST && k.kept * 2 >= k.all;
}

/** Forms of the small words a structure is made of. */
const FORMS: Record<string, readonly string[]> = {
  be: ['be', 'am', 'is', 'are', 'was', 'were', 'been', "i'm", "you're", "he's", "she's", "it's", "we're", "they're", "that's", "isn't", "wasn't", "aren't", "weren't"],
  was: ['was', 'were', "wasn't", "weren't"],
  have: ['have', 'has', 'had', "i've", "you've", "we've", "they've", "he's", "she's", "it's"],
  had: ['had', "i'd", "you'd", "he'd", "she'd", "we'd", "they'd"],
  would: ['would', "i'd", "you'd", "he'd", "she'd", "we'd", "they'd"],
  "haven't": ["haven't", "hasn't"], "didn't": ["didn't", "don't", "doesn't"], "don't": ["don't", "doesn't", "didn't"],
  "it's": ["it's", 'it'], "there's": ["there's", 'there'], "i'll": ["i'll", "he'll", "she'll", "we'll", "you'll", "they'll", "it'll", "that'll", 'will'],
  feel: ['feel', 'feels', 'felt'], keep: ['keep', 'keeps', 'kept'], let: ['let', 'lets', "let's"], get: ['get', 'gets', 'got', 'getting'], run: ['run', 'runs', 'ran', 'running'],
  stop: ['stop', 'stops', 'stopped'], spend: ['spend', 'spends', 'spent', 'spending'], takes: ['takes', 'took', 'take'], forget: ['forget', 'forgets', 'forgot'],
  make: ['make', 'makes', 'made'], look: ['look', 'looks', 'looked', 'looking'], looks: ['looks', 'looked'], turns: ['turns', 'turned'], end: ['end', 'ends', 'ended'],
  think: ['think', 'thinking'], want: ['want', 'wants', 'wanted'], remind: ['remind', 'reminds', 'reminded'], wish: ['wish', 'wishes', 'wished'], sick: ['sick', 'tired'],
};
const HOLE = new Set(['do', 'doing', 'done', 'did', 'someone', 'something', 'me', 'er', 'x', 'much', 'than']);

/**
 * Where a structure ("end up doing") stands in a sentence, as pieces of it: [text, belongs to the structure]. Only the words
 * that make the structure are marked, never a guess: the whole sentence comes back unmarked when they are not all there.
 */
export function mark(sentence: string, en: string): (readonly [string, boolean])[] {
  const tokens = sentence.split(/(\s+)/);
  const at = tokens.flatMap((t, i) => (words(t).length ? [{ i, w: words(t)[0] }] : []));
  for (const form of en.split(' / ')) {
    const parts = form.replace(/\([^)]*\)/g, ' ').split(/[…,]/).map((p) => words(p).filter((w) => !HOLE.has(w))).filter((p) => p.length);
    const hits = new Set<number>();
    let from = 0;
    const all = parts.every((p) => {
      // neighbours in the structure may have one small word between them ("it takes me")
      for (let s = from; s < at.length; s++) {
        const got: number[] = [];
        let k = s;
        for (const w of p) {
          const ok = (n: number) => n < at.length && ((FORMS[w] ?? [w]).includes(at[n].w) || (w === 'be' && /'s$/.test(at[n].w)));
          const step = ok(k) ? k : got.length && ok(k + 1) ? k + 1 : got.length && ok(k + 2) ? k + 2 : -1;
          if (step < 0) break;
          got.push(step);
          k = step + 1;
        }
        if (got.length === p.length) {
          got.forEach((n) => hits.add(at[n].i));
          from = k;
          return true;
        }
      }
      return false;
    });
    if (!all || !hits.size) continue;
    const out: [string, boolean][] = [];
    tokens.forEach((t, i) => {
      const on = hits.has(i) || (/^\s+$/.test(t) && hits.has(i - 1) && hits.has(i + 1));
      const last = out[out.length - 1];
      if (last && last[1] === on) last[0] += t;
      else out.push([t, on]);
    });
    return out;
  }
  return [[sentence, false]];
}
