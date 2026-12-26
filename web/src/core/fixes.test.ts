// Slips of the first weeks that a learner met: each one stays fixed.
import { expect, test } from 'vitest';
import { fixable, headOf, points, usable } from './explain';
import { fromAi, readAnswer } from './aiGrade';
import { byRows, diffWords, gather, gradeLocally, rightText, shortened } from './grade';
import { applyDoc, cleanDoc, emptyDoc, mergeDocs } from './merge';
import { cutSentences } from './ownText';
import { dayPlan, find, session, startSession } from './plan';
import { addDays, emptyProgress, record } from './progress';
import { change, cleanSettings, settings } from './settings';

const row = (wrong: string, right: string) => ({ wrong, right });
test('each correction of the AI is one place, with its own reason', () => {
  const typed = 'He told to me go to home';
  const right = 'He told me to go home';
  const rows = [row('to', ''), row('', 'to'), row('to', '')];
  const r = byRows(typed, right, rows)!;
  expect(rightText(r.segs)).toBe(right);
  expect(r.order).toEqual([0, 1, 2]);
  const mistakes = r.order.map((k) => ({ ...rows[k], topic: 'gioi-tu' as const, why: `why ${k}` }));
  expect(points({ segs: r.segs, mistakes, paired: true }).points.map((p) => p.reasons[0].why)).toEqual(['why 0', 'why 1', 'why 2']);
});
test('rows that do not lead to the corrected sentence are not used', () => {
  expect(byRows('I go home', 'I went home', [row('eat', 'ate')])).toBeNull();
  expect(byRows('I wake up', 'I woke up', [row('wake up', 'woke up')])!.segs).toEqual([{ same: 'I' }, { wrong: 'wake', right: 'woke' }, { same: 'up' }]);
});
test('another spelling or a space before a stop is no mistake', () => {
  for (const [a, b] of [['I dont know', "I don't know"], ['Are you out yet ?', 'Are you out yet?'], ['It is eight o clock', "It is eight o'clock"], ['If it rains,I stay', 'If it rains, I stay']]) expect(diffWords(a, b).every((s) => 'same' in s), a).toBe(true);
});
test('amounts and short forms stay whole in the learner\'s own text', () => {
  expect(cutSentences('Tiền nhà tháng này 3.500.000 đồng. Mình ở TP.HCM từ năm 2010. Mua rau, thịt, v.v. rồi về!')).toEqual(['Tiền nhà tháng này 3.500.000 đồng.', 'Mình ở TP.HCM từ năm 2010.', 'Mua rau, thịt, v.v. rồi về!']);
});
test('good English with a question inside, or "there\'s", is not struck out', () => {
  const s = { vi: '', model: 'What time is it?', also: [], hints: ['', ''], slips: [['what time it is', 'what time is it', 'cau-hoi', ''], ['there have', 'there is', 'be', ''], ['wake', 'woke', 'qua-khu', '']].map(([wrong, right, topic, why]) => ({ wrong, right, topic, why })) } as never;
  for (const t of ['I asked him what time it is now', "There's nobody here today"]) expect(gradeLocally(s, t).verdict, t).toBe('unsure');
  expect(gradeLocally(s, 'What time it is?').verdict).toBe('bad');
  expect(rightText(gradeLocally(s, "This time I'm wake up now").segs)).toBe("This time I'm woke up now");
});

const say = (id: string, t: string) => gradeLocally(find(`s:${id}`)!.sentence, t);
test('good English that is not in the list is never called wrong', () => {
  for (const [id, t] of [
    ['hoi-duong:6', 'Do you know where I can get one around here?'], ['quan-quen:0', "There's a really tasty bun rieu stall at the entrance to my alley."],
    ['hoc-lai-xe:1', "I've practiced a lot, but I'm still scared of backing up."], ['nuoi-ca:6', 'My brother told me it was because they kept opening their mouths.'],
    ['tap-dan:1', 'I practice for a half hour every night after work.'], ['chay-tron-mua:6', 'I stood there for almost one hour and still came home soaking wet.'],
    ['cho-muon-tien:1', "He said he'd give me the money back at the end of the month, but it's already August."], ['cho-muon-tien:3', 'The other day I even saw him upload photos from Da Lat.'],
    ['khong-ngu-duoc:4', 'I might as well get up and wash dishes.'], ['ket-thang-may:6', "From then on, I've always taken the stairs."],
    ['goi-pho:1', 'A bowl of pho with rare beef for me, please. No green onions.'], ['cat-toc:5', 'I asked, "Why is it so short?" and she said it made me look younger.'],
    ['ba-gia:1', "We asked, and he said he just ate something bad and it'd go away after a few days."], ['tap-the-duc:0', 'My doctor said I should exercise much more.'],
  ]) expect(say(id, t).verdict, t).not.toBe('bad');
});
test('the usual slips are still found, and the correction keeps the words beside them', () => {
  for (const [id, t, has] of [
    ['coi-phim-gi:0', 'What we should watch tonight?', 'What should we'], ['quan-quen:1', "I'm used to eat there two or three times a week.", 'I used to eat there'],
    ['ai-do-rac:1', 'Not yet. I do it later.', "Not yet. I'll do it later."], ['di-ung:5', 'It took half hour for the itching to calm down.', 'took half an hour'],
    ['cat-toc:5', 'I asked why is it so short, and she said it made me look younger.', 'why it was so short'],
  ]) {
    const g = say(id, t);
    expect(g.verdict, t).toBe('bad');
    expect(rightText(g.segs), t).toContain(has);
  }
  expect(say('xin-ve-som:2', "Three thirty. My son's teacher called and said he's a fever.").verdict).not.toBe('ok');
});
test('one session is the day: the number asked for, and no second one after it', () => {
  for (const per of [4, 6, 8]) {
    let p = emptyProgress();
    let day = '2026-12-01';
    for (let d = 0; d < 40; d++, day = addDays(day, 1)) {
      const { fresh } = dayPlan(1, per, p, day);
      expect(fresh.length, `${per} a day, day ${d}`).toBeLessThanOrEqual(per + 1);
      expect(fresh.length * 2, `${per} a day, day ${d}`).toBeGreaterThanOrEqual(per);
      fresh.forEach((id, i) => (p = record(p, { id, ok: true }, day, d * 1000 + i + 1)));
      expect(dayPlan(1, per, p, day).fresh, `${per} a day, day ${d}, after the session`).toEqual([]);
    }
  }
});
test('a hint does not make a card disappear sooner', () => {
  const start = { ...emptyProgress(), cards: { 's:di-tre:0': { due: '2026-12-03', step: 0, miss: 2 } } };
  expect(record(start, { id: 's:di-tre:0', ok: true, hint: true }, '2026-12-03').cards['s:di-tre:0']).toEqual({ due: '2026-12-05', step: 0, miss: 2 });
});
test('a machine where no level was chosen never overwrites one where it was', () => {
  const doc = (level: 0 | 3, perDay: 4 | 8, at: number) => ({ ...emptyDoc(), settings: { level, perDay, fix: true, at } });
  expect(mergeDocs(doc(0, 4, 99), doc(3, 8, 1)).settings).toEqual({ level: 3, perDay: 8, fix: true, at: 1 });
});
test('"What do we eat tonight?" is one mistake, with a reason that is true', () => {
  const s = find('s:com-toi:0')!.sentence;
  const g = gradeLocally(s, 'Are you hungry? What do we eat tonight?');
  expect(g).toMatchObject({ verdict: 'bad', sure: true, head: 'Đúng ý, sai 1 chỗ' });
  expect(g.mistakes[0].why).toContain('thói quen');
  expect(gradeLocally(s, 'Are you hungry? What do we have for dinner?').mistakes).toHaveLength(1);
});
test('what an AI changes in two places for one reason is one place, and a "yet" nobody asked for is not there', () => {
  const typed = 'Are you hungry? What do we cook tonight?';
  const why = 'Hỏi chuyện tối nay thì dùng *are*.';
  const g = fromAi(typed, { right: false, corrected: 'Are you hungry yet? What are we cooking tonight?', mistakes: [{ topic: 'tuong-lai', wrong: 'do', right: 'are', why }] });
  expect(headOf(g)).toBe('Đúng ý, sai 1 chỗ');
  expect(points(g).points).toEqual([{ wrong: 'do we cook', right: 'are we cooking', reasons: [expect.objectContaining({ why })] }]);
  expect(rightText(g.segs)).toBe('Are you hungry? What are we cooking tonight?');
  // nothing but the "yet": right. With a reason of its own it stays
  const yet = (mistakes: Parameters<typeof fromAi>[1]['mistakes']) => fromAi('Have you eaten?', { right: false, corrected: 'Have you eaten yet?', mistakes });
  expect(yet([]).verdict).toBe('ok');
  expect(yet([{ topic: 'thieu-y', wrong: '', right: 'yet', why: 'Có *chưa* thì thêm *yet*.' }]).verdict).toBe('bad');
  // two mistakes stay two
  const two = fromAi('Do you see him tomorrow at work?', { right: false, corrected: 'Will you meet him tomorrow at work?', mistakes: [{ topic: 'tuong-lai', why: 'Ngày mai thì dùng *will*.' }] });
  expect(points(two).points).toHaveLength(2);
});
test('a sentence the AI wrote half anew: a place for each mistake it speaks of, not for each word', () => {
  const typed = 'not care about the skin but two version of Snape make people think different when see Harry, funny right?';
  const corrected = "It's not about skin color, but the two versions of Snape make people think differently when they see Harry, which is funny.";
  const all = [m('sai-nghia', 'not care about the skin', "It's not about skin color"), m('so-nhieu', 'two version', 'the two versions'), m('tu-loai', 'think different', 'think differently'), m('thieu-chu', 'when see', 'when they see'), m('dung-tu', 'funny right?', 'which is funny.')];
  // every change has its reason
  expect(headOf(fromAi(typed, { right: false, corrected, mistakes: all }))).toBe('Chưa đúng ý, sai 5 chỗ');
  // the last two are missing
  const g = fromAi(typed, { right: false, corrected, mistakes: all.slice(0, 3) });
  expect(rightText(g.segs)).toBe(corrected);
  expect(points(g).points.map((p) => [p.wrong, p.right, p.reasons.length])).toEqual([
    ['not care about the skin', "It's not about skin color", 1], ['two version', 'the two versions', 1], ['different', 'differently', 1], ['', 'they', 0], ['', 'which is', 0], ['right', '', 0],
  ]);
  expect(headOf(g)).toBe('Chưa đúng ý, sai nhiều chỗ');
  // "about", "skin", "two" and the like are the learner's own, and right
  expect(usable(g)).toBe(14);
  // few of them: they can be counted
  expect(headOf(fromAi('I go home and sleep', { right: false, corrected: 'I went home and slept', mistakes: [m('qua-khu', 'go', 'went')] }))).toBe('Đúng ý, sai 2 chỗ');
});
const m = (topic: string, wrong: string, right: string, why = `Vì sao *${right || wrong}*.`) => ({ topic, wrong, right, why });
test('a correction never cuts a change in two, and a line about the whole sentence does not swallow the others', () => {
  const cut = fromAi('Yesterday he go to home late and eat alone', { right: false, corrected: 'Yesterday he went home late and ate alone', mistakes: [m('qua-khu', 'go', 'went'), m('gioi-tu', 'to', '')] });
  expect(points(cut).points.map((p) => [p.wrong, p.right, p.reasons.length])).toEqual([['go to', 'went', 2], ['eat', 'ate', 0]]);
  const typed = 'Yesterday I go to the school with my friend by bike';
  const corrected = 'I went to school with my friends by bike yesterday';
  const whole = fromAi(typed, { right: false, corrected, mistakes: [m('trat-tu', typed, corrected, 'Nói trước *yesterday* cũng được.'), m('qua-khu', 'go', 'went'), m('mao-tu', 'the', ''), m('so-nhieu', 'friend', 'friends')] });
  expect(points(whole).points.map((p) => [p.wrong, p.right])).toEqual([['Yesterday', ''], ['go', 'went'], ['the', ''], ['friend', 'friends'], ['', 'yesterday']]);
  expect(points(whole).points.flatMap((p) => p.reasons)).toHaveLength(4);
});
test('a reason stands on the place it was written for, not on a longer one with the same small words', () => {
  const g = fromAi('I go to the market for buy fish and visit friend at hospital', { right: false, corrected: 'I went to the market to buy fish and visited a friend at the hospital', mistakes: [m('dang-tu', 'go to the market for buy', 'went to the market to buy'), m('mao-tu', 'hospital', 'the hospital', 'Bệnh viện cụ thể nên có *the*.')] });
  expect(points(g).points.map((p) => [p.wrong, p.right, p.reasons[0]?.topic])).toEqual([['go to the market for', 'went to the market to', 'dang-tu'], ['visit', 'visited a', undefined], ['', 'the', 'mao-tu']]);
});
test('one word of the sample is no try: the answer is shown', () => {
  const g = gradeLocally(find('s:com-toi:0')!.sentence, 'hungry');
  expect([g.verdict, fixable(g)]).toEqual(['bad', false]);
});
test('whatever the lines of the AI are, the marks still read as what was typed and as the corrected sentence', () => {
  const pool = 'i go went to the a home school with my friend friends and when they see it is not about two version versions late'.split(' ');
  let x = 7;
  const next = (n: number) => (x = (x * 48271) % 2147483647) % n;
  const some = (n: number) => Array.from({ length: next(n) + 1 }, () => pool[next(pool.length)]);
  const read = (segs: ReturnType<typeof gather>, side: 'wrong' | 'right') => segs.map((s) => ('same' in s ? s.same : s[side])).filter(Boolean).join(' ');
  for (let i = 0; i < 1500; i++) {
    const typed = some(12);
    const right = typed.flatMap((w) => (next(4) ? [w] : next(2) ? some(2) : []));
    const part = (list: string[]) => { const from = next(list.length + 1); return list.slice(from, from + next(5)).join(' '); };
    const rows = Array.from({ length: next(6) }, () => row(part(typed), part(right)));
    const d = diffWords(typed.join(' '), right.join(' '));
    const made = gather(d, rows);
    expect(read(made, 'wrong')).toBe(read(d, 'wrong'));
    expect(read(made, 'right')).toBe(read(d, 'right'));
    expect(made.filter((s) => 'wrong' in s).length).toBeLessThanOrEqual(d.filter((s) => 'wrong' in s).length);
  }
});
test('corrections without a place in the sentence change nothing in the marks', () => {
  const d = diffWords('He told to me go to home', 'He told me to go home');
  for (const rows of [[], [row('eat', 'ate')], [row('me', 'me')], [row('', '')]]) expect(gather(d, rows)).toEqual(d);
});
test('"Tự sửa" turned off stays off beside a tab from before it existed, and the later choice wins', () => {
  const off = cleanDoc({ settings: { level: 2, perDay: 4, fix: false, at: 5 } });
  const old = cleanDoc({ settings: { level: 2, perDay: 4, at: 5 } });
  expect(old.settings.fix).toBe(true);
  expect(mergeDocs(off, old).settings.fix).toBe(false);
  expect(mergeDocs(old, off).settings.fix).toBe(false);
  expect(mergeDocs(off, cleanDoc({ settings: { level: 2, perDay: 4, fix: true, at: 6 } })).settings.fix).toBe(true);
  change({ fix: false });
  expect(settings.get()).toMatchObject({ fix: false });
  expect(settings.get().at).toBeGreaterThan(0);
  settings.set(cleanSettings(null));
});
test('a question without its opening, as people say it, is right', () => {
  const s = find('s:com-toi:0')!.sentence;
  expect(gradeLocally(s, 'hungry? what should we eat tonight?').verdict).toBe('ok');
  expect(gradeLocally(s, 'Are you hungry? What should we eat tonight?').verdict).toBe('ok');
  expect(gradeLocally(s, 'I hungry. What should we eat tonight?').verdict).not.toBe('ok');
  expect(shortened('Are you hungry? Do you want some phở?')).toEqual(['hungry? Do you want some phở?', 'Are you hungry? want some phở?', 'hungry? want some phở?']);
  expect(shortened('I know how you are. Do you?')).toEqual([]);
  expect(shortened('Did you eat? I do. You have you.')).toEqual([]);
});
test('an AI that wants "Are you hungry?" does not make "Hungry?" wrong', () => {
  const s = find('s:com-toi:0')!.sentence;
  const ask = (sentence: string, typed: string) => readAnswer(`{"right": false, "sentence": "${sentence}"}\n{"type": "thieu-y", "wrong": "", "correct": "Are you", "why": "Thiếu ý."}`, true, typed, s);
  expect(ask('Are you hungry? What do you wanna eat tonight?', 'hungry? what do you wanna eat tonight?')).toMatchObject({ right: true });
  expect(ask('Are you hungry? What should we eat tonight?', 'hungry? what we should eat tonight?')).toMatchObject({ right: false });
});
test('what was done on the phone is not asked again on the PC', () => {
  const ids = [0, 1, 2].map((i) => `s:di-tre:${i}`);
  const done = (list: string[]) => ({ ...emptyDoc(), progress: { ...emptyProgress(), seen: Object.fromEntries(list.map((id) => [id, { day: '2030-01-01', at: Date.now() + 60_000, ok: true }])) } });
  startSession('Buổi hôm nay', '#/', ids);
  applyDoc(done([ids[0], ids[2]]));
  expect(session.get()!.items).toEqual([ids[1]]);
  // being typed: it stays
  session.set({ ...session.get()!, text: 'It was' });
  applyDoc(done(ids));
  expect(session.get()!.items).toEqual([ids[1]]);
  session.set({ ...session.get()!, text: '' });
  applyDoc(done(ids));
  expect(session.get()).toBeNull();
});
