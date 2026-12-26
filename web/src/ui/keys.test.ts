import { describe, expect, it } from 'vitest';
import { keyOf } from './keys';

const press = (code: string, more: Partial<Parameters<typeof keyOf>[0]> = {}) => ({ code, key: '', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...more });
const ctrl = { ctrlKey: true };

describe('the keys of the translation screen', () => {
  it('the Ctrl keys work while typing too', () => {
    for (const typing of [true, false]) {
      expect(keyOf(press('Space', ctrl), typing)).toBe('listen');
      expect(keyOf(press('Slash', ctrl), typing)).toBe('hint');
      expect(keyOf(press('BracketRight', ctrl), typing)).toBe('skip');
    }
  });
  it('a letter, a number or "?" typed in the answer stays a letter', () => {
    for (const [code, key, name] of [['KeyR', 'r', 'again'], ['KeyS', 's', 'save'], ['Digit1', '1', 'right'], ['Numpad2', '2', 'wrong'], ['Enter', 'Enter', 'go']] as const) {
      expect(keyOf(press(code, { key }), true)).toBeUndefined();
      expect(keyOf(press(code, { key }), false)).toBe(name);
    }
    expect(keyOf(press('Slash', { key: '?', shiftKey: true }), true)).toBeUndefined();
    expect(keyOf(press('Slash', { key: '?', shiftKey: true }), false)).toBe('keys');
  });
  it("the browser's own keys are left alone", () => {
    expect(keyOf(press('KeyR', ctrl), false)).toBeUndefined();
    expect(keyOf(press('KeyR', { metaKey: true }), false)).toBeUndefined();
    expect(keyOf(press('Digit1', { altKey: true }), false)).toBeUndefined();
    expect(keyOf(press('KeyR', { shiftKey: true }), false)).toBeUndefined();
  });
});
