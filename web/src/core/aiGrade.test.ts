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
