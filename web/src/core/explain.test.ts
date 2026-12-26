import { describe, expect, it } from 'vitest';
import { FRAMES } from '../content';
import { fromAi, readAnswer } from './aiGrade';
import { caretOf, fixable, headOf, kept, mark, points, spots } from './explain';
import { gradeLocally, rightText, sameWords, samePlain } from './grade';
import { find } from './plan';
import type { Grade, Sentence } from './types';

describe('one go at putting it right alone', () => {
  const typed = 'This morning I sleep over because I forgot set the clock.';
  const g = fromAi(typed, {
    right: false,
    corrected: 'This morning I overslept because I forgot to set the alarm.',
    mistakes: [
      { topic: 'dung-tu', wrong: 'sleep over', right: 'overslept', why: '*Sleep over* là ngủ lại nhà người khác.' },
      { topic: 'dang-tu', wrong: '', right: 'to', why: 'Sau *forget* phải có *to*.' },
      { topic: 'dung-tu', wrong: 'clock', right: 'alarm', why: 'Báo thức là *alarm*.' },
    ],
  });
  const bad = (segs: Grade['segs']): Grade => ({ verdict: 'bad', head: '', segs, mistakes: [] });

  it('says where and what kind, never what belongs there', () => {
    expect(spots(g)).toEqual([
      { wrong: 'sleep over', after: 'I', topic: 'dung-tu' },
      { wrong: '', after: 'forgot', topic: 'dang-tu' },
      { wrong: 'clock', after: 'the', topic: 'dung-tu' },
    ]);
    expect(JSON.stringify(spots(g))).not.toMatch(/overslept|alarm|"to"/);
  });
  it('has the places before the AI has said what kind they are', () => {
    const live = fromAi(typed, { right: false, corrected: 'This morning I overslept because I forgot to set the alarm.', mistakes: [] }, true);
    expect(spots(live).map((s) => [s.wrong, s.topic])).toEqual([['sleep over', undefined], ['', undefined], ['clock', undefined]]);
    expect(fixable(live)).toBe(true);
  });
  it('knows a missing first word, and the word before a gap without its comma', () => {
    expect(spots(bad([{ wrong: '', right: 'The' }, { same: 'shop is open' }]))).toEqual([{ wrong: '', after: '', topic: undefined }]);
    expect(spots(bad([{ same: 'Last night,' }, { wrong: '', right: 'I' }, { same: 'slept early.' }]))[0].after).toBe('night');
  });
  it('a word missing right behind another mistake is not missing at the start', () => {
    const go = fromAi('Yesterday I go school by bike.', {
      right: false,
      corrected: 'Yesterday I went to school by bike.',
      mistakes: [{ topic: 'qua-khu', wrong: 'go', right: 'went', why: 'Chuyện hôm qua.' }, { topic: 'gioi-tu', wrong: '', right: 'to', why: 'Đi tới đâu thì có *to*.' }],
    });
    expect(spots(go)).toEqual([{ wrong: 'go', after: 'I', topic: 'qua-khu' }, { wrong: '', after: 'go', topic: 'gioi-tu' }]);
  });
  it('says which one when the word stands there twice', () => {
    const s = { model: 'Going to go home and visit my grandma.', also: [], slips: [{ wrong: 'visit to', right: 'visit', topic: 'gioi-tu' as const, why: 'x' }] };
    expect(spots(gradeLocally(s, 'Going to go home and visit to my grandma.'))).toEqual([{ wrong: 'to', after: 'visit', topic: 'gioi-tu', twice: true }]);
  });
  it('two mistakes the app knows by itself keep their own kinds', () => {
    const s = find('s:di-tre:0')!.sentence;
    const two = gradeLocally(s, 'I forgot to sleep this morning because I forgot setting my alarm last night.');
    expect(spots(two).map((x) => [x.wrong, x.topic])).toEqual([['forgot to sleep', 'tung-chu'], ['setting', 'dang-tu']]);
  });
  it('a Vietnamese word is not cut at its last letter', () => {
    const g2 = gradeLocally(find('s:goi-pho:1')!.sentence, "I'll have a bowl phở with rare beef. No green onions, please.");
    expect(rightText(g2.segs)).toContain('a bowl of phở with');
  });
  it('puts the caret behind the first place', () => {
    const at = (t: string, segs: Grade['segs']) => `${t.slice(0, caretOf(t, segs))}|${t.slice(caretOf(t, segs))}`;
    expect(at(typed, g.segs)).toBe('This morning I sleep over| because I forgot set the clock.');
    expect(at('I was a sick, today', [{ same: 'I was' }, { wrong: 'a', right: '' }, { same: 'sick, today' }])).toBe('I was a| sick, today');
    expect(at('I forgot set it.', [{ same: 'I forgot' }, { wrong: '', right: 'to' }, { same: 'set it.' }])).toBe('I forgot| set it.');
    expect(at('shop is open', [{ wrong: '', right: 'The' }, { same: 'shop is open' }])).toBe('|shop is open');
    expect(at('I like it.', [{ same: 'I like' }, { wrong: 'it.', right: 'them.' }])).toBe('I like it|.');
    // the corrected sentence is written in fewer words, or with other spaces, than the typed one
    expect(at('I am not sure but he go home.', [{ same: "I'm not sure but he" }, { wrong: 'go', right: 'went' }, { same: 'home.' }])).toBe('I am not sure but he go| home.');
    expect(at('Yesterday , I go late .', [{ same: 'Yesterday, I' }, { wrong: 'go', right: 'went' }, { same: 'late.' }])).toBe('Yesterday , I go| late .');
  });
  it('is only asked for when there are a few places in a sentence that stands', () => {
    expect(kept(g)).toEqual({ kept: 8, all: 11 });
    expect(fixable(g)).toBe(true);
    const gap = { wrong: 'x', right: 'y' };
    expect(fixable(bad([{ same: 'a b c d e f' }, gap, { same: 'g' }, gap, { same: 'h' }, gap, { same: 'i' }, gap]))).toBe(false);
    // neighbours are one place
    expect(fixable(bad([{ same: 'a b c d e f' }, gap, gap, { same: 'g' }, gap, { same: 'h' }, gap]))).toBe(true);
    expect(fixable(bad([{ same: 'I' }, { wrong: 'very like go market', right: 'love going to the market' }]))).toBe(false);
    expect(fixable({ ...g, verdict: 'ok' })).toBe(false);
    expect(fixable({ ...g, verdict: 'unsure' })).toBe(false);
  });
  it('"it is been" is not what "it\'s been" says', () => {
    expect(sameWords('It is been three weeks.', "It's been three weeks.")).toBe(true);
    expect(samePlain('It is been three weeks.', "It's been three weeks.")).toBe(false);
    expect(samePlain("it's been three weeks", "It's been three weeks.")).toBe(true);
    expect(samePlain("It's been three weeks.", 'It has been three weeks.')).toBe(true);
  });
  it('is not asked for after keys hit at random', () => {
    const s = { model: 'I forgot to set the alarm.', also: [] };
    expect(fixable(gradeLocally(s, 'asdf qwer zxcv'))).toBe(false);
  });
});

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
