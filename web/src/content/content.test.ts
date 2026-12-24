import { describe, expect, it } from 'vitest';
import { answers, gradeLocally, isRight } from '../core/grade';
import { keysOf } from '../core/normalize';
import { expand } from '../core/pattern';
import { isTopic, type Sentence } from '../core/types';
import { FRAME_BY_ID, FRAMES, PASSAGES } from './index';

const all = PASSAGES.flatMap((p) => p.sentences.map((s, i) => ({ p, s, at: `${p.id}:${i}` })));
const padded = (text: string) => keysOf(text, true).map((k) => ` ${k} `);
const problems = (f: (s: Sentence, at: string) => string | false | undefined) => all.flatMap(({ s, at }) => { const x = f(s, at); return x ? [`${at} ${x}`] : []; });

describe('passages', () => {
  it('have ids of their own, enough sentences, every level', () => {
    expect(new Set(PASSAGES.map((p) => p.id)).size).toBe(PASSAGES.length);
    for (const p of PASSAGES) expect(p.sentences.length, p.id).toBeGreaterThanOrEqual(6);
    for (const l of [1, 2, 3, 4]) expect(PASSAGES.filter((p) => p.level === l).length).toBeGreaterThanOrEqual(6);
  });
  it('name structures that exist, none above their level', () => {
    expect(problems((s) => s.frame !== undefined && !FRAME_BY_ID.has(s.frame) && s.frame)).toEqual([]);
    expect(all.filter(({ p, s }) => s.frame && FRAME_BY_ID.get(s.frame)!.level > p.level).map(({ p, s, at }) => `${at} level ${p.level}: ${s.frame}`)).toEqual([]);
  });
  it('use every structure at least once', () => {
    const used = new Set(all.map(({ s }) => s.frame));
    expect(FRAMES.filter((f) => !used.has(f.id)).map((f) => f.id)).toEqual([]);
  });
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
      const keys = answers(s).flatMap((a) => padded(a).map((k) => [k, a] as const));
      for (const slip of s.slips) {
        for (const w of expand(slip.wrong).flatMap((x) => padded(x))) {
          const hit = keys.find(([k]) => k.includes(w));
          if (hit) return `"${w.trim()}" is in: ${hit[1]}`;
        }
      }
      return undefined;
    })).toEqual([]);
  });
  it('correct a mistake to words of an accepted answer', () => {
    expect(problems((s) => {
      const keys = answers(s).flatMap(padded);
      const bad = s.slips.find((x) => x.right && !padded(x.right).some((r) => keys.some((k) => k.includes(r))));
      return bad && `"${bad.right}" is in no answer`;
    })).toEqual([]);
  });
  it('explain mistakes shortly, with closed stars and a known topic', () => {
    expect(problems((s) => s.slips.some((x) => !isTopic(x.topic) || x.why.length > 130) && 'slip')).toEqual([]);
    expect(problems((s) => [...s.hints, ...s.slips.map((x) => x.why)].some((t) => (t.match(/\*/g)?.length ?? 0) % 2) && 'stars')).toEqual([]);
    expect(problems((s) => s.slips.length === 0 && 'no usual mistake')).toEqual([]);
  });
});

describe('structures', () => {
  it('have an id of their own and at least four short sentences', () => {
    expect(FRAME_BY_ID.size).toBe(FRAMES.length);
    for (const f of FRAMES) expect(f.drills.length, f.id).toBeGreaterThanOrEqual(4);
  });
  it('accept their own answers, with sane patterns', () => {
    const bad = FRAMES.flatMap((f) => f.drills.flatMap((d, i) => {
      const list = answers(d);
      const twice = list.find((a) => /\b(\w+) \1\b/i.test(a) && !/\bhad had\b/i.test(a));
      return !isRight(d, d.model) || list.length > 6000 || list.some((a) => /[{}|]/.test(a)) || twice ? [`${f.id}:${i} ${list.length} ${twice ?? ''}`] : [];
    }));
    expect(bad).toEqual([]);
  });
});

describe('grading the first passage without AI', () => {
  const s = PASSAGES[0].sentences[0];
  it('finds both usual mistakes and marks them in the learner\'s own words', () => {
    const g = gradeLocally(s, 'I wake up late this morning because I forgot setting my alarm.');
    expect(g).toMatchObject({ verdict: 'bad', head: 'Đúng ý, sai 2 chỗ', sure: true });
    expect(g.segs).toEqual([{ same: 'I' }, { wrong: 'wake up', right: 'woke up' }, { same: 'late this morning because I' }, { wrong: 'forgot setting', right: 'forgot to set' }, { same: 'my alarm.' }]);
  });
  it('says it is not sure about anything else', () => {
    expect(gradeLocally(s, 'My alarm was not on so I got up late.')).toMatchObject({ verdict: 'unsure', sure: false });
  });
});
