import { describe, expect, it } from 'vitest';
import { FRAMES } from '../content';
import { fromAi, readAnswer } from './aiGrade';
import { headOf, mark, points } from './explain';
import type { Sentence } from './types';

describe('an answer of the AI on the screen', () => {
  // what a learner really got on 2026-12-24: stars in the sentence, and a missing "to" called a missing idea
  const g = fromAi('This morning I sleep over because I forgot set the clock', {
    right: false,
    corrected: 'This morning I *overslept* because I forgot *to set* the *alarm*.',
    mistakes: [
      { topic: 'dung-tu', why: '*Sleep over* là ngủ lại nhà người khác. Ngủ quên là *overslept*.' },
      { topic: 'thieu-y', why: 'Thiếu *to* trước *set*.' },
      { topic: 'dung-tu', why: '**Clock** là đồng hồ, báo thức là **alarm**.' },
    ],
  });
  it('has no stars in the sentence, and a missing small word is no missing idea', () => {
    expect(JSON.stringify(g.segs)).not.toContain('*');
    expect(g.head).toBe('Đúng ý, sai 3 chỗ');
    expect(g.mistakes[1].topic).toBe('dang-tu');
    expect(g.mistakes[2].why).toBe('*Clock* là đồng hồ, báo thức là *alarm*.');
  });
  it('gives each correction its own reason', () => {
    const { points: list, rest } = points(g);
    expect(list.map((p) => [p.wrong, p.right, p.reasons.length])).toEqual([['sleep over', 'overslept', 1], ['', 'to', 1], ['clock', 'alarm', 1]]);
    expect(rest).toEqual([]);
  });
  it('says as many places as are marked, and does not say the same thing twice', () => {
    const two = fromAi('finnaly I buy both.', {
      right: false,
      corrected: 'Finally I bought both.',
      mistakes: [
        { topic: 'hien-tai', why: 'Thì hiện tại không đúng, phải dùng *thì quá khứ*.' },
        { topic: 'chinh-ta', why: 'Chữ *finnaly* sai chính tả, phải là *finally*.' },
        { topic: 'chia-dong-tu', why: 'Động từ *buy* phải chia theo *thì quá khứ*, dùng *bought*.' },
      ],
    });
    expect(headOf(two)).toBe('Đúng ý, sai 2 chỗ');
    expect(points(two).points.map((p) => p.reasons.map((r) => r.topic))).toEqual([['chinh-ta'], ['chia-dong-tu']]);
    expect(points(two).rest).toEqual([]);
  });
  it('drops stars that do not pair up', () => {
    expect(fromAi('I go', { right: false, corrected: 'I went', mistakes: [{ topic: 'qua-khu', why: 'Chuyện xong rồi: *went.' }] }).mistakes[0].why).toBe('Chuyện xong rồi: went.');
  });
});

describe('an answer that is still being written', () => {
  const both = { vi: '', model: 'We ended up buying both.', also: [], hints: ['', ''], slips: [] } as Sentence;
  const readLines = (text: string, whole: boolean, typed = 'finnaly I buy both') => readAnswer(text, whole, typed, both);
  const all = 'We ended up buying both.\ndung-tu | finnaly I | We ended up | *End up* là rốt cuộc.\nqua-khu | buy | buying | Sau *end up* là *buying*.';
  it('shows nothing before the corrected sentence is whole', () => {
    expect(readLines('We ended', false)).toBeNull();
    expect(readLines('We ended up buying both.\n', false)).toEqual({ right: false, corrected: 'We ended up buying both.', mistakes: [] });
  });
  it('shows a reason as far as it is written, with its stars closed', () => {
    expect(readLines(all.slice(0, all.indexOf(' up* là')), false)!.mistakes).toEqual([{ topic: 'dung-tu', wrong: 'finnaly I', right: 'We ended up', why: '*End*' }]);
    for (let n = 1; n <= all.length; n++) expect((readLines(all.slice(0, n), false)?.mistakes ?? []).every((m) => m.why.split('*').length % 2)).toBe(true);
    expect(readLines(all, true)!.mistakes).toHaveLength(2);
  });
  it('knows a plain OK, and survives a code fence', () => {
    expect(readLines('OK', true)!.right).toBe(true);
    expect(readLines('```\nI left.\n```', true, 'I leave')).toEqual({ right: false, corrected: 'I left.', mistakes: [] });
  });
});

describe('the structure inside a sentence', () => {
  const show = (s: string, en: string) => mark(s, en).map(([t, on]) => (on ? `[${t}]` : t)).join('');
  it('is found in its other forms', () => {
    expect(show('We ended up staying home.', 'end up doing')).toBe('We [ended up] staying home.');
    expect(show('It takes me an hour to get there.', 'it takes (me) … to do')).toBe('[It takes] me an hour [to] get there.');
    expect(show('The dog barked.', 'end up doing')).toBe('The dog barked.');
  });
  it('is found in most of the short sentences, and never changes one', () => {
    const all = FRAMES.flatMap((f) => f.drills.map((d) => ({ en: f.en, s: d.model })));
    for (const { en, s } of all) expect(mark(s, en).map((x) => x[0]).join('')).toBe(s);
    expect(all.filter(({ en, s }) => mark(s, en).some((x) => x[1])).length / all.length).toBeGreaterThan(0.8);
  });
});
