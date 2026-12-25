import { beforeEach, expect, it, vi } from 'vitest';
import type { Found } from './plan';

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
