import { expect, it } from 'vitest';
import { onToast, toast } from './press';

it('a message said before the page is drawn is shown once, when its place is there', () => {
  const shown: string[] = [];
  toast('sớm');
  onToast((m) => shown.push(m));
  expect(shown).toEqual(['sớm']);
  toast('sau');
  onToast(null);
  onToast((m) => shown.push(m));
  expect(shown).toEqual(['sớm', 'sau']);
});
