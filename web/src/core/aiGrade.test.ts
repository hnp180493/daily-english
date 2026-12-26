import { beforeEach, expect, it, vi } from 'vitest';
import type { Found } from './plan';
import { PASSAGES } from '../content';

const said = vi.hoisted(() => ({ text: '', breakAfter: 0 }));
vi.mock('./ai', () => ({
  aiStream: async (_: unknown, onDelta: (piece: string, soFar: string) => void) => {
    const all = said.breakAfter ? said.text.slice(0, said.breakAfter) : said.text;
    for (let n = 1; n <= all.length; n++) onDelta(all[n - 1], all.slice(0, n));
    if (said.breakAfter) throw new Error('mất mạng');
    return { text: said.text };
  },
}));
const { gradeWithAi } = await import('./aiGrade');
const f = { id: 's:x:0', sentence: { vi: 'Rốt cuộc tụi mình ở nhà.', model: 'We ended up staying home.', also: [], hints: ['', ''] } } as unknown as Found;
beforeEach(() => void (said.breakAfter = 0));

it('never calls it right when the AI put nothing right and did not say OK', async () => {
  for (const text of ['fdsà', 'fdsà\nsai-nghia | fdsà |  | Không ra câu.']) {
    said.text = text;
    expect((await gradeWithAi(f, 'fdsà')).verdict, text).not.toBe('ok');
  }
  said.text = '{"right": true}';
  expect((await gradeWithAi(f, 'In the end we stayed home')).verdict).toBe('ok');
  said.text = 'OK';
  expect((await gradeWithAi(f, 'In the end we stayed home')).verdict).toBe('ok');
});
it('shows the corrected sentence before the reasons, and keeps it when the line breaks', async () => {
  said.text = 'We stayed home.\nqua-khu | stay | stayed | Chuyện xong rồi: *stayed*.';
  const parts: number[] = [];
  const g = await gradeWithAi(f, 'We stay home', undefined, (p) => parts.push(p.mistakes.length));
  expect(parts[0]).toBe(0);
  expect(g.mistakes).toHaveLength(1);
  said.breakAfter = 30;
  expect((await gradeWithAi(f, 'We stay home')).verdict).toBe('bad');
  said.breakAfter = 5;
  await expect(gradeWithAi(f, 'We stay home')).rejects.toThrow('mất mạng');
});

const late = { id: 's:x:1', sentence: { vi: 'Dậy là gần tám giờ rồi.', model: 'When I woke up, it was almost eight.', also: [], hints: ['', ''] } } as unknown as Found;
const TYPED = 'It was almost eight when i wake up';
const RIGHT = 'It was almost eight when I woke up.';
const ROW = 'qua-khu | wake up | woke up | Chuyện sáng nay: *woke up*.';
it('finds the sentence whatever a model writes around it, and strikes out only what changed', async () => {
  const [H, B] = [`{"right": false, "sentence": "${RIGHT}"}`, '{"type": "qua-khu", "wrong": "wake up", "correct": "woke up", "why": "Chuyện sáng nay: *woke up*."}'];
  const answers = [
    `${H}\n${B}`, `\`\`\`json\n${H}\n${B}\n\`\`\``, `Here is my answer:\n${H}\n${B}\n[END]`, `[${H},\n${B}]`, `{"right":false,"sentence":"${RIGHT}","mistakes":[${B}]}`, JSON.stringify([JSON.parse(H), JSON.parse(B)], null, 2),
    `{"right": false, "sentence": "corrected"}\n${B}`, `{"right": false, "sentence": "Corrected: ${RIGHT}"}\n${B}`, `{"right": false}\n${B}`, B,
    `${H}\n${B.replace('*woke up*', '"woke up" là')}`, `${H}\n{"type": "dung-tu", "wrong": "i", "correct": "I", "why": "Viết hoa."}\n${B}`, `${H}\n${B.slice(0, -2)}`,
    `${RIGHT}\n${ROW}`, `corrected\n${RIGHT}\n${ROW}`, `"corrected"\n${RIGHT}\n${ROW}`, `corrected:\n${RIGHT}\n${ROW}`, `Corrected: ${RIGHT}\n${ROW}`, `**Corrected sentence:** "${RIGHT}"\n\n${ROW}`,
    `corrected | ${RIGHT}\n${ROW}`, `Line 1: ${RIGHT}\n${ROW}`, `Line 1 is corrected\n${RIGHT}\n${ROW}`, `Here is the corrected sentence:\n${RIGHT}\n${ROW}`, `Câu sửa: ${RIGHT}\n${ROW}`, `Wrong\n${RIGHT}\n${ROW}`,
    `${TYPED}\n${RIGHT}\n${ROW}`, `\`\`\`text\n${RIGHT}\n- ${ROW}\n\`\`\``, `${RIGHT}\n1. ${ROW}`, `corrected\n${ROW}`, ROW,
    `${RIGHT}\n| topic | wrong | right | why |\n|---|---|---|---|\n| ${ROW} |`, `${RIGHT}\ndung-tu | i | I | *I* luôn viết hoa.\n${ROW}`,
  ];
  for (const text of answers) {
    said.text = text;
    const parts: string[] = [];
    const g = await gradeWithAi(late, TYPED, undefined, (p) => parts.push(JSON.stringify(p.segs)));
    const struck = g.segs.flatMap((x) => ('wrong' in x ? [`${x.wrong} > ${x.right}`] : []));
    expect(struck, text).toEqual(['wake > woke']);
    expect(g.mistakes.map((m) => m.right), text).toEqual(['woke up']);
    for (const p of parts) expect(p, text).toContain('It was almost eight when');
  }
});
it('explains a mistake the app knows with the reason of the app', async () => {
  const sentence = { ...late.sentence, slips: [{ wrong: 'wake up', right: 'woke up', topic: 'qua-khu' as const, why: 'Lời của app: *woke up*.' }] };
  said.text = '{"right": false, "sentence": "It was nearly eight when I woke up."}\n{"type": "thieu-y", "wrong": "wake up", "correct": "woke up", "why": "Câu này cần rõ hơn."}\n{"type": "dung-tu", "wrong": "near", "correct": "nearly", "why": "Gần là *nearly*."}';
  const g = await gradeWithAi({ ...late, sentence } as Found, 'It was near eight when I wake up');
  expect(g.mistakes.map((m) => [m.topic, m.why])).toEqual([['dung-tu', 'Gần là *nearly*.'], ['qua-khu', 'Lời của app: *woke up*.']]);
  // and it does not become right because the AI says so of a sentence of its own, without the mistake
  said.text = '{"sentence": "It was nearly eight when I woke up.", "was_wrong": []}';
  expect(await gradeWithAi({ ...late, sentence } as Found, 'It was near eight when I wake up')).toMatchObject({ verdict: 'bad', head: 'Có ít nhất 1 chỗ sai' });
});
it('lets good English be right when it only looks like a known mistake', async () => {
  const at = (id: string) => ({ sentence: PASSAGES.find((p) => p.id === id.split(':')[0])!.sentences[Number(id.split(':')[1])] }) as Found;
  for (const [id, t] of [['di-an-cuoi:5', "I'm thinking of asking my brother to lend me one."], ['cho-muon-tien:0', 'A friend borrowed five million dong from me back in March.'], ['con-khong-an:3', 'I told my mom, "Please don\'t give her snacks before meals."']]) {
    said.text = JSON.stringify({ sentence: t, was_wrong: [] });
    expect(await gradeWithAi(at(id), t), t).toMatchObject({ verdict: 'ok', head: 'Đúng' });
  }
  said.text = JSON.stringify({ sentence: 'I told my mom, "Please do not give her snacks before meals."', was_wrong: [] });
  expect((await gradeWithAi(at('con-khong-an:3'), 'I told my mom, "Please don\'t give her snacks before meals."')).verdict).toBe('ok');
  // word-for-word Vietnamese is never good, whoever says so
  said.text = '{"sentence": "how about goint out for bun bo? long time no eat yet", "was_wrong": []}';
  expect((await gradeWithAi(at('com-toi:1'), 'how about goint out for bun bo? long time no eat yet')).verdict).toBe('bad');
});
it('reads what is said of the learner, not of the sentence the AI wrote, and waits for it', async () => {
  const row = '{"type": "dung-tu", "wrong": "wake up", "correct": "woke up", "why": "Chuyện đã qua (qua-khu): *woke up*."}';
  said.text = `{"sentence": "${RIGHT}", "was_wrong": ["wake up"]}\n${row}`;
  const parts: string[] = [];
  const g = await gradeWithAi(late, TYPED, undefined, (p) => parts.push(p.verdict));
  expect([g.verdict, g.mistakes[0].why]).toEqual(['bad', 'Chuyện đã qua: *woke up*.']);
  expect(parts[0]).toBe('bad');
  // said another way, and right all the same: nothing is struck out, not even for a moment
  said.text = '{"sentence": "It was almost eight when I got up.", "was_wrong": []}';
  parts.length = 0;
  expect((await gradeWithAi(late, TYPED, undefined, (p) => parts.push(p.verdict))).verdict).toBe('ok');
  expect(parts).toEqual([]);
  // nothing wrong, it says, and writes it all anew: the learner is asked to compare
  said.text = '{"sentence": "I got up, and by that time it was nearly eight o\'clock.", "was_wrong": []}';
  expect((await gradeWithAi(late, 'By eight almost I wake')).verdict).toBe('unsure');
  said.text = `{"sentence": "${RIGHT}", "was_wrong": []}\n${row}`;
  expect((await gradeWithAi(late, TYPED)).verdict).toBe('bad');
  // a reason in English is not shown, the correction is
  said.text = `{"sentence": "${RIGHT}", "was_wrong": ["wake"]}\n{"type": "qua-khu", "wrong": "wake", "correct": "woke", "why": "The Vietnamese sentence is about the past, 'dậy rồi', so English needs *woke*."}`;
  expect(await gradeWithAi(late, TYPED)).toMatchObject({ verdict: 'bad', mistakes: [], head: 'Sai 1 chỗ' });
});
it('never strikes out the whole sentence for something that is no sentence', async () => {
  // wrong, it says, and leaves the sentence as it was (a free model on 2026-12-25, about a right one)
  const unchanged = `{"right": false, "sentence": "${TYPED}"}\n{"type": "dang-tu", "wrong": "almost", "correct": "nearly", "why": "Sai."}`;
  for (const text of [unchanged, '{"right": false, "sentence": "corrected"}', '{"right": false, "sentence": "..."}', '{', '{"right": fal', 'corrected', 'corrected\nsai', 'woke up', 'The learner used the wrong tense here.', 'Câu này sai thì quá khứ.', '{"right":false}', `corrected\nqua-khu | nothing | woke up | Sai.`]) {
    said.text = text;
    const seen: unknown[] = [];
    const g = await gradeWithAi(late, TYPED, undefined, (p) => seen.push(p));
    expect([g.verdict, seen.length], text).toEqual(['unsure', 0]);
  }
});
