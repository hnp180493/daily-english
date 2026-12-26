import { beforeEach, expect, it } from 'vitest';
import { applyDoc, cleanDoc, docText, emptyDoc, localDoc, mergeDocs } from './merge';
import { find } from './plan';
import { cleanSaved, isSaved, saved, savedIds, toggleSaved } from './saved';

const S = 's:di-tre:0';
const P = 'p:di-tre';
const F = 'f:forget-to:0';
beforeEach(() => void saved.set({}));

it('keeps a thing, takes it out, newest first', () => {
  toggleSaved(S, 10);
  toggleSaved(P, 20);
  toggleSaved(F, 30);
  expect(savedIds(saved.get())).toEqual([F, P, S]);
  toggleSaved(P, 40);
  expect(savedIds(saved.get())).toEqual([F, S]);
  expect(isSaved(saved.get(), P)).toBe(false);
  // a passage is not a sentence to translate
  expect([S, F, P].map((id) => !!find(id))).toEqual([true, true, false]);
});
it('taken out here, it does not come back from another machine, also when the clock here is behind', () => {
  toggleSaved(S, 1000);
  const other = localDoc();
  toggleSaved(S, 5);
  for (const m of [mergeDocs(localDoc(), other), mergeDocs(other, localDoc())]) expect(savedIds(m.saved)).toEqual([]);
  toggleSaved(S, 6);
  expect(savedIds(mergeDocs(other, localDoc()).saved)).toEqual([S]);
});
it('goes with the account and the file, and a machine that knows nothing of it takes nothing away', () => {
  toggleSaved(S, 10);
  const doc = cleanDoc(JSON.parse(docText(localDoc())));
  saved.set({});
  applyDoc(doc);
  expect(savedIds(saved.get())).toEqual([S]);
  const { saved: _, ...old } = emptyDoc();
  expect(savedIds(mergeDocs(localDoc(), cleanDoc(old)).saved)).toEqual([S]);
});
it('leaves out what it cannot read', () => {
  expect(cleanSaved({ [S]: { at: 1, off: 'yes' }, [F]: { at: 2, off: true }, x: { at: 1 }, [P]: { at: '1' }, 's:a:0': null })).toEqual({ [S]: { at: 1 }, [F]: { at: 2, off: true } });
  for (const raw of [null, [], 'x', 3]) expect(cleanSaved(raw)).toEqual({});
});
