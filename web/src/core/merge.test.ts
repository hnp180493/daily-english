import { describe, expect, it } from 'vitest';
import { NewerApp, round, type Memory, type Place, type Remote, type Row } from './cloud/sync';
import { parseConfig } from './cloud/config';
import { cleanDoc, docText, emptyDoc, mergeDocs, type Doc } from './merge';
import { oldTexts } from './ownText';
import { addDays, dueIds, emptyProgress, record, type Progress } from './progress';

const D = '2026-12-24';
const T = Date.parse('2026-12-24T03:00Z');
const S = 's:di-tre:0';
const F = 'f:forget-to:0';
const doc = (x: Partial<Doc>): Doc => cleanDoc({ ...emptyDoc(), ...x });
const own = (id: string) => ({ id: `cua-ban-${id}`, title: id, level: 1 as const, own: true, sentences: [{ vi: 'Chào.', model: 'Hi.', also: [], hints: ['', ''] as const, slips: [] }] });

/** A repeatable learner: some sentences, right and wrong, on some days. */
function learner(seed: number, from: Progress = emptyProgress(), n = 40): Progress {
  let x = seed;
  const next = (max: number) => (x = (x * 48271) % 2147483647) % max;
  let p = from;
  for (let i = 0; i < n; i++) {
    const id = next(2) ? `s:di-tre:${next(6)}` : `f:${['forget-to', 'end-up'][next(2)]}:${next(4)}`;
    const day = addDays(D, i >> 2);
    p = record(p, { id, ok: next(3) > 0, ...(next(4) ? {} : { hint: true }), frame: id.startsWith('s:') ? 'forget-to' : undefined, ...(next(3) ? { said: `i sleep ${next(9)}`, ...(next(2) ? { fixed: 'I overslept' } : {}) } : {}) }, day, T + i * 21_600_000 + next(1000));
  }
  return p;
}

describe('merging two copies', () => {
  const base = learner(7);
  const docs = [11, 12, 13, 14, 15].map((s, i) => doc({
    progress: learner(s, i % 2 ? base : undefined, 10 + i * 9),
    settings: { level: ((i % 4) + 1) as 1, perDay: 4, fix: i % 2 > 0, at: i % 3 },
    own: [own(`a${i}`), own('b')],
    gone: i === 2 ? ['cua-ban-a1'] : [],
    saved: { [S]: i % 2 ? { at: 5, off: true } : { at: 5 + (i >> 2) }, [`p:a${i % 3}`]: { at: i }, [F]: i > 2 ? { at: i, off: true } : { at: 3 } },
  }));
  it('is the same in any order, any number of times', () => {
    for (const a of docs) {
      expect(docText(mergeDocs(a, a))).toBe(docText(mergeDocs(a, emptyDoc())));
      for (const b of docs) {
        const ab = mergeDocs(a, b);
        expect(docText(ab)).toBe(docText(mergeDocs(b, a)));
        expect(docText(mergeDocs(ab, b))).toBe(docText(ab));
        for (const c of docs) expect(docText(mergeDocs(ab, c))).toBe(docText(mergeDocs(a, mergeDocs(b, c))));
      }
    }
  });
  it('survives being written down and read again', () => {
    const ab = mergeDocs(docs[0], docs[1]);
    expect(docText(cleanDoc(JSON.parse(docText(ab))))).toBe(docText(ab));
  });
  it('keeps what both did, and a card stands where it was moved last', () => {
    const p = record(emptyProgress(), { id: S, ok: false }, D, T);
    const right = record(p, { id: S, ok: true }, '2026-12-26', T + 2e8);
    const m = mergeDocs(doc({ progress: p }), doc({ progress: right })).progress;
    expect(m.cards[S]).toMatchObject({ step: 1, due: '2026-12-31' });
    expect(m.log).toHaveLength(2);
    const other = record(p, { id: F, ok: true }, '2026-12-25', T + 1e8);
    expect(mergeDocs(doc({ progress: right }), doc({ progress: other })).progress.log).toHaveLength(3);
  });
  it('what was written comes with the grade it belongs to, also past a machine that does not know of it', () => {
    const p = record(emptyProgress(), { id: S, ok: false, said: 'i sleep late', fixed: 'I overslept' }, D, T);
    const bare = record(emptyProgress(), { id: S, ok: false }, D, T);
    const [a, b] = [doc({ progress: p }), doc({ progress: bare })];
    for (const m of [mergeDocs(a, b), mergeDocs(b, a)]) expect(m.progress.seen[S]).toMatchObject({ said: 'i sleep late', fixed: 'I overslept' });
    const later = record(p, { id: S, ok: false, said: '' }, '2026-12-26', T + 2e8);
    expect(mergeDocs(a, doc({ progress: later })).progress.seen[S]).toEqual({ day: '2026-12-26', at: T + 2e8, ok: false, said: '', first: { at: T, ok: false, said: 'i sleep late', fixed: 'I overslept' } });
  });
  it('the first version is the oldest either machine knows', () => {
    const a = record(emptyProgress(), { id: S, ok: false, said: 'i sleep late' }, D, T);
    const b = record(emptyProgress(), { id: S, ok: true, said: 'I overslept' }, '2026-12-26', T + 2e8);
    for (const m of [mergeDocs(doc({ progress: a }), doc({ progress: b })), mergeDocs(doc({ progress: b }), doc({ progress: a }))]) {
      expect(m.progress.seen[S]).toMatchObject({ ok: true, said: 'I overslept', first: { at: T, ok: false, said: 'i sleep late' } });
    }
    expect(mergeDocs(doc({ progress: a }), doc({ progress: a })).progress.seen[S].first).toBeUndefined();
  });
  it('a sentence learned on one machine does not come back from the other', () => {
    const p = record(emptyProgress(), { id: S, ok: true, hint: true }, D, T);
    const done = record(p, { id: S, ok: true }, '2026-12-26', T + 2e8);
    expect(done.cards[S]).toBeUndefined();
    expect(dueIds(mergeDocs(doc({ progress: p }), doc({ progress: done })).progress, '2027-01-30')).not.toContain(S);
  });
  it('the level chosen last wins; a deleted text stays deleted', () => {
    const m = mergeDocs(doc({ settings: { level: 3, perDay: 8, fix: true, at: 5 }, own: [own('x')] }), doc({ settings: { level: 1, perDay: 4, fix: false, at: 9 }, gone: ['cua-ban-x'] }));
    expect(m.settings).toEqual({ level: 1, perDay: 4, fix: false, at: 9 });
    expect(m.own).toEqual([]);
  });
});

/** The table: one row, written only on the rev it was read at. */
function table() {
  const t = { row: null as Row | null, reads: 0, writes: 0, before: () => {} };
  const remote: Remote = {
    rev: async () => t.row?.rev ?? null,
    read: async () => (t.reads++, t.row && { ...t.row }),
    async write(value, base) {
      t.before();
      if ((t.row?.rev ?? null) !== base) return null;
      t.writes++;
      t.row = { value, rev: (base ?? 0) + 1 };
      return t.row.rev;
    },
  };
  return { t, remote };
}
function browser(d: Doc = emptyDoc()) {
  const b = { doc: d, mem: { owner: '', synced: '' } as Memory, aside: new Map<string, Doc>(), seen: null as Row | null };
  const place: Place = {
    local: () => b.doc,
    apply: (x) => void (b.doc = x),
    memory: () => b.mem,
    remember: (m) => void (b.mem = m),
    aside: (u) => b.aside.get(u) ?? null,
    putAside: (u, x) => void (x ? b.aside.set(u, x) : b.aside.delete(u)),
  };
  return { b, sync: async (remote: Remote, user = 'an') => (b.seen = await round(user, remote, place, b.mem.owner === user ? b.seen : null, () => true)) };
}

describe('a round with the account', () => {
  it('two machines end up the same, and a quiet round reads and writes nothing', async () => {
    const { t, remote } = table();
    const [x, y] = [browser(doc({ progress: learner(3) })), browser(doc({ progress: learner(4) }))];
    await x.sync(remote);
    await y.sync(remote);
    await x.sync(remote);
    expect(docText(x.b.doc)).toBe(docText(y.b.doc));
    const { reads, writes } = t;
    await x.sync(remote);
    await y.sync(remote);
    expect([t.reads, t.writes]).toEqual([reads, writes]);
  });
  it('another machine writes in between: nothing of either is lost', async () => {
    const { t, remote } = table();
    const [x, y] = [browser(doc({ own: [own('x')] })), browser(doc({ own: [own('y')] }))];
    let once = true;
    t.before = () => {
      if (once) {
        once = false;
        t.row = { rev: 41, value: docText(y.b.doc) };
      }
    };
    await x.sync(remote);
    expect(cleanDoc(JSON.parse(t.row!.value)).own.map((p) => p.title).sort()).toEqual(['x', 'y']);
  });
  it('someone else signs in on this browser: neither sees the other\'s work, and nothing unsent is lost', async () => {
    const [an, binh] = [table(), table()];
    const { b, sync } = browser(doc({ own: [own('a1')] }));
    await sync(an.remote, 'an');
    b.doc = mergeDocs(b.doc, doc({ own: [own('a2')] })); // not sent yet
    await sync(binh.remote, 'binh');
    expect(b.doc.own).toEqual([]);
    expect(binh.t.row).toBeNull();
    b.doc = doc({ own: [own('b1')] });
    await sync(binh.remote, 'binh');
    await sync(an.remote, 'an');
    expect(b.doc.own.map((p) => p.title).sort()).toEqual(['a1', 'a2']);
    expect(binh.t.row!.value).toContain('b1');
    expect(an.t.row!.value).not.toContain('b1');
  });
  it('never writes over a row it cannot read', async () => {
    for (const value of ['{"v":2}', '[]', 'null']) {
      const { t, remote } = table();
      t.row = { rev: 1, value };
      await expect(browser(doc({ own: [own('x')] })).sync(remote)).rejects.toThrow(NewerApp);
      expect(t.row.value).toBe(value);
    }
  });
  it('nothing learned yet: no row', async () => {
    const { t, remote } = table();
    await browser().sync(remote);
    expect(t.row).toBeNull();
  });
});

describe('from the old Daily English', () => {
  const old = (x: object) => ({ exercises: [{ title: 'Đi chợ', createdAt: '2026-05-12T01:00:00.000Z', sourceText: 'Tôi đi chợ. Trời mưa.', englishText: 'I went to the market. It rained.', ...x }] });
  it('a text whose sentences pair up comes along, always under the same id', () => {
    const [p] = oldTexts(old({}));
    expect(p.sentences.map((s) => [s.vi, s.model])).toEqual([['Tôi đi chợ.', 'I went to the market.'], ['Trời mưa.', 'It rained.']]);
    expect(oldTexts(old({}))[0].id).toBe(p.id);
  });
  it('one that does not pair up, or is broken, is left out', () => {
    for (const x of [old({ englishText: 'I went to the market and it rained.' }), old({ createdAt: 'x' }), old({ sourceText: 1 }), {}, null]) expect(oldTexts(x)).toEqual([]);
  });
});

it('a key that opens everything is refused', () => {
  const jwt = (role: string) => `x.${btoa(JSON.stringify({ role }))}.y`;
  expect(parseConfig('https://a.supabase.co', jwt('anon'))).not.toBeNull();
  expect(parseConfig('https://a.supabase.co', jwt('service_role'))).toBeNull();
  expect(parseConfig('https://a.supabase.co', 'sb_secret_x')).toBeNull();
  expect(parseConfig('http://a.supabase.co', 'k')).toBeNull();
  expect(parseConfig(undefined, 'k')).toBeNull();
});
