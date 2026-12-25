// Turning a grade into what the learner reads: every correction with its own reason, and the taught structure found again
// inside a sentence. Tested in explain.test.ts.
import type { Grade, Mistake, Seg } from './types';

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
  const left: Mistake[] = [];
  const near = (p: Point, said: string[]) => {
    const [w, r] = [new Set(words(p.wrong)), new Set(words(p.right))];
    return said.reduce((n, x) => n + (w.has(x) ? 2 : 0) + (r.has(x) ? 2 : 0), 0);
  };
  for (const m of g.mistakes) {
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

/** "Đúng ý, sai 3 chỗ" with the number of places marked in the sentence, so what is said and what is seen agree. */
export function headOf(g: Pick<Grade, 'head' | 'segs' | 'mistakes' | 'paired'>): string {
  const n = points(g).points.length;
  return n && /^(Đúng ý|Chưa đúng ý), sai \d+ chỗ$/.test(g.head) ? g.head.replace(/\d+/, String(n)) : g.head;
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
