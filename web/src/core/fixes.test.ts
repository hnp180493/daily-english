// Slips of the first weeks that a learner met: each one stays fixed.
import { expect, test } from 'vitest';
import { points } from './explain';
import { byRows, diffWords, gradeLocally, rightText } from './grade';
import { cutSentences } from './ownText';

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
  for (const [a, b] of [['I dont know', "I don't know"], ['Are you out yet ?', 'Are you out yet?'], ['If it rains,I stay', 'If it rains, I stay']]) expect(diffWords(a, b).every((s) => 'same' in s), a).toBe(true);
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
