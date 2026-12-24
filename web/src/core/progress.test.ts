import { describe, expect, it } from 'vitest';
import { FRAMES, PASSAGES } from '../content';
import { cardsToItems, currentPassage, dayPlan, drillOf, find, sentenceIds } from './plan';
import { addDays, cleanProgress, dueIds, emptyProgress, habits, record, thinking, usableFrames, type Outcome, type Progress } from './progress';

const D = '2026-12-24';
const all = (p: Progress, list: Outcome[], day = D) => list.reduce((x, o) => record(x, o, day), p);
const S = 's:di-tre:0';

describe('a passage sentence', () => {
  it('right: its structure comes back in two days, not the sentence', () => {
    const p = record(emptyProgress(), { id: S, ok: true, frame: 'forget-to' }, D);
    expect(p.cards).toEqual({ 'f:forget-to': { due: '2026-12-26', step: 0, miss: 0 } });
  });
  it('wrong: comes back as itself, spaced out, and is done after four right answers in a row', () => {
    let p = record(emptyProgress(), { id: S, ok: false }, D);
    const days: string[] = [];
    for (let i = 0; p.cards[S] && i < 9; i++) {
      days.push(p.cards[S].due);
      p = record(p, { id: S, ok: true }, p.cards[S].due);
    }
    expect(days).toEqual(['2026-12-26', '2026-12-31', '2027-01-12', '2027-02-11']);
  });
  it('right with a hint or on the learner\'s word: exactly once more', () => {
    for (const how of [{ hint: true }, { mine: true }]) {
      const p = record(emptyProgress(), { id: S, ok: true, ...how }, D);
      expect(p.cards[S].due).toBe('2026-12-26');
      expect(record(p, { id: S, ok: true }, '2026-12-26').cards[S]).toBeUndefined();
      expect(record(p, { id: S, ok: false }, '2026-12-26').cards[S]).toMatchObject({ step: 0, miss: 1 });
    }
  });
  it('practised before its day: the date stays', () => {
    const p = record(emptyProgress(), { id: S, ok: false }, D);
    expect(record(p, { id: S, ok: true }, D).cards[S]).toEqual(p.cards[S]);
  });
});

describe('a structure', () => {
  it('returns in a sentence not seen yet, and is usable after two later days', () => {
    const f = FRAMES[0];
    let p = record(emptyProgress(), { id: S, ok: true, frame: f.id }, D);
    const shown: string[] = [];
    for (const day of ['2026-12-26', '2026-12-31', '2027-01-12', '2027-02-11']) {
      const [item] = cardsToItems(dueIds(p, day), p);
      shown.push(item);
      p = record(p, { id: item, ok: true }, day);
      expect(usableFrames(p).length, day).toBe(day >= '2026-12-31' ? 1 : 0);
    }
    expect(new Set(shown).size).toBe(4);
    expect(p.cards[`f:${f.id}`]).toEqual({ due: '2027-03-28', step: 4, miss: 0 });
    expect(drillOf(f, p)).toBe(shown[0]);
  });
  it('wrong: back tomorrow', () => {
    expect(record(emptyProgress(), { id: 'f:end-up:1', ok: false }, D).cards['f:end-up']).toEqual({ due: '2026-12-25', step: 0, miss: 1 });
  });
});

describe('the plan of a day', () => {
  it('starts with new sentences, then short ones on the same structures', () => {
    const x = dayPlan(1, 4, emptyProgress(), D);
    expect(x.review).toEqual([]);
    expect(x.fresh).toEqual(sentenceIds(PASSAGES[0]).slice(0, 4));
    expect(x.short.map((id) => find(id)!.frame!.id)).toEqual(['forget-to', 'have-to', 'almost']);
  });
  it('is over once the day has its sentences, and more can be asked for', () => {
    const p = all(emptyProgress(), sentenceIds(PASSAGES[0]).slice(0, 4).map((id) => ({ id, ok: true })));
    expect(dayPlan(1, 4, p, D)).toMatchObject({ fresh: [], short: [], passage: null });
    expect(dayPlan(1, 4, p, D, true).fresh).toEqual(sentenceIds(PASSAGES[0]).slice(4));
    expect(dayPlan(1, 4, p, addDays(D, 1)).fresh).toEqual(sentenceIds(PASSAGES[0]).slice(4));
  });
  it('reviews take nothing from the new sentences of the day', () => {
    const old = all(emptyProgress(), sentenceIds(PASSAGES[0]).map((id) => ({ id, ok: false })), '2026-12-20');
    const p = all(old, sentenceIds(PASSAGES[0]).map((id) => ({ id, ok: true })));
    expect(dayPlan(1, 4, p, D).fresh).toHaveLength(4);
  });
  it('goes on to the harder level when one is finished', () => {
    const p = all(emptyProgress(), PASSAGES.filter((x) => x.level === 2).flatMap(sentenceIds).map((id) => ({ id, ok: true })));
    expect(currentPassage(2, p)?.level).toBe(3);
    expect(currentPassage(1, p)?.level).toBe(1);
    const every = all(emptyProgress(), PASSAGES.flatMap(sentenceIds).map((id) => ({ id, ok: true })));
    expect(currentPassage(4, every)).toBeNull();
  });
  it('a year of daily work never piles up: at most a handful a day', () => {
    let p = emptyProgress();
    let max = 0;
    let waiting = 0;
    for (let i = 0; i < 365; i++) {
      const day = addDays(D, i);
      const x = dayPlan(1, 4, p, day);
      const items = [...x.review, ...x.fresh, ...x.short];
      max = Math.max(max, items.length);
      p = all(p, items.map((id, k) => ({ id, ok: (i + k) % 4 !== 0, frame: find(id)!.sentence.frame })), day);
      waiting = Math.max(waiting, dueIds(p, day).length);
    }
    expect(max).toBeLessThanOrEqual(18);
    expect(waiting).toBeLessThan(40);
    expect(currentPassage(1, p)).toBeNull();
  });
});

describe('numbers shown to the learner', () => {
  it('a mistake made once is no habit', () => {
    const p = all(emptyProgress(), [{ id: S, ok: false, topics: ['qua-khu', 'mao-tu'] }, { id: 's:di-tre:1', ok: false, topics: ['qua-khu'] }]);
    expect(habits(p, D)).toEqual([{ topic: 'qua-khu', n: 2 }]);
  });
  it('thinking time needs enough right short sentences, and an earlier stretch to compare with', () => {
    const t = (n: number, think: number) => Array.from({ length: n }, () => ({ id: 'f:end-up:0', ok: true, think }));
    expect(thinking(all(emptyProgress(), t(9, 4000)), D)).toBeNull();
    const old = all(emptyProgress(), t(10, 8000), '2026-11-01');
    expect(thinking(all(old, [...t(10, 4000), { id: 'f:end-up:0', ok: true, think: 300_000 }]), D)).toEqual({ now: 4, before: 8 });
  });
  it('broken stored data reads as nothing', () => {
    expect(cleanProgress({ cards: { 'f:x': 1, bad: {} }, seen: [], log: [null, { day: 'x' }] })).toEqual(emptyProgress());
  });
});
