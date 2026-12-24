// The checks of every accepted answer and every usual mistake. Slow, so content.a.test.ts and content.b.test.ts take half of the passages each.
import { describe, expect, it } from 'vitest';
import { answers, isRight } from '../core/grade';
import { keysOf } from '../core/normalize';
import { expand } from '../core/pattern';
import { isTopic, type Passage, type Sentence } from '../core/types';

const padded = (text: string) => keysOf(text, true).map((k) => ` ${k} `);
const read = new Map<Sentence, string>();
/** Every accepted answer of a sentence as compared, a line each, made once for all the checks. */
const keysIn = (s: Sentence) => read.get(s) ?? read.set(s, answers(s).flatMap(padded).join('\n')).get(s)!;

export const checkAnswers = (passages: readonly Passage[]) => describe(`the answers of ${passages.length} passages`, { timeout: 60_000 }, () => {
  const all = passages.flatMap((p) => p.sentences.map((s, i) => ({ s, at: `${p.id}:${i}` })));
  const problems = (f: (s: Sentence, at: string) => string | false | undefined) => all.flatMap(({ s, at }) => { const x = f(s, at); return x ? [`${at} ${x}`] : []; });
  it('have patterns that close and stay small', () => {
    expect(problems((s) => answers(s).some((a) => /[{}|]/.test(a)) && 'braces')).toEqual([]);
    expect(problems((s) => answers(s).length > 6000 && String(answers(s).length))).toEqual([]);
    expect(problems((s) => { const d = answers(s).find((a) => /\b(\w+) \1\b/i.test(a) && !/\bhad had\b|\bthat that\b/i.test(a)); return d && `doubled word: ${d}`; })).toEqual([]);
  });
  it('accept their own answer as a learner types it', () => {
    expect(problems((s) => !isRight(s, s.model) && s.model)).toEqual([]);
    expect(problems((s) => !isRight(s, s.model.toLowerCase().replace(/[.,!?"]/g, '')) && s.model)).toEqual([]);
  });
  it('never call an accepted answer a mistake', () => {
    expect(problems((s) => {
      const keys = keysIn(s);
      for (const slip of s.slips) {
        for (const w of expand(slip.wrong).flatMap((x) => padded(x))) {
          const at = keys.indexOf(w);
          if (at >= 0) return `"${w.trim()}" is in: ${keys.slice(keys.lastIndexOf('\n', at) + 1).split('\n')[0]}`;
        }
      }
      return undefined;
    })).toEqual([]);
  });
  it('correct a mistake to words of an accepted answer', () => {
    expect(problems((s) => {
      const keys = keysIn(s);
      const bad = s.slips.find((x) => x.right && !padded(x.right).some((r) => keys.includes(r)));
      return bad && `"${bad.right}" is in no answer`;
    })).toEqual([]);
  });
  it('explain mistakes shortly, with closed stars and a known topic', () => {
    expect(problems((s) => s.slips.some((x) => !isTopic(x.topic) || x.why.length > 130) && 'slip')).toEqual([]);
    expect(problems((s) => [...s.hints, ...s.slips.map((x) => x.why)].some((t) => (t.match(/\*/g)?.length ?? 0) % 2) && 'stars')).toEqual([]);
    expect(problems((s) => s.slips.length === 0 && 'no usual mistake')).toEqual([]);
  });
});
