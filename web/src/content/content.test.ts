import { describe, expect, it } from 'vitest';
import { answers, gradeLocally, isRight } from '../core/grade';
import { LEVEL_IDS, THEME_IDS } from '../core/types';
import { FRAME_BY_ID, FRAMES, PASSAGES } from './index';

const all = PASSAGES.flatMap((p) => p.sentences.map((s, i) => ({ p, s, at: `${p.id}:${i}` })));

describe('passages', () => {
  it('have ids of their own, enough sentences, every level', () => {
    expect(new Set(PASSAGES.map((p) => p.id)).size).toBe(PASSAGES.length);
    for (const p of PASSAGES) expect(p.sentences.length, p.id).toBeGreaterThanOrEqual(6);
    for (const l of [1, 2, 3, 4]) expect(PASSAGES.filter((p) => p.level === l).length).toBeGreaterThanOrEqual(6);
  });
  it('are about something, and every theme has some in every level', () => {
    expect(PASSAGES.filter((p) => !p.theme).map((p) => p.id)).toEqual([]);
    expect(THEME_IDS.flatMap((t) => LEVEL_IDS.filter((l) => PASSAGES.filter((p) => p.theme === t && p.level === l).length < 2).map((l) => `${t} ${l}`))).toEqual([]);
  });
  it('name structures that exist, none above their level', () => {
    expect(all.filter(({ s }) => s.frame !== undefined && !FRAME_BY_ID.has(s.frame)).map(({ s, at }) => `${at} ${s.frame}`)).toEqual([]);
    expect(all.filter(({ p, s }) => s.frame && FRAME_BY_ID.get(s.frame)!.level > p.level).map(({ p, s, at }) => `${at} level ${p.level}: ${s.frame}`)).toEqual([]);
  });
  it('use every structure at least once', () => {
    const used = new Set(all.map(({ s }) => s.frame));
    expect(FRAMES.filter((f) => !used.has(f.id)).map((f) => f.id)).toEqual([]);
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
    expect(g.segs).toEqual([{ same: 'I' }, { wrong: 'wake', right: 'woke' }, { same: 'up late this morning because I forgot' }, { wrong: 'setting', right: 'to set' }, { same: 'my alarm.' }]);
  });
  it('says it is not sure about anything else', () => {
    expect(gradeLocally(s, 'My alarm was not on so I got up late.')).toMatchObject({ verdict: 'unsure', sure: false });
  });
});
