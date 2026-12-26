// The keys of the translation screen. A key presses the button that is on the screen (its data-key), so it does what the
// button does and nothing when the button is not there. The Ctrl keys are Daily Listening's (its src/core/shortcuts.ts)
// and work while typing; the plain ones are the old site's and wait until nobody types.
import { useEffect } from 'react';

export type KeyName = 'listen' | 'hint' | 'skip' | 'again' | 'right' | 'wrong' | 'go' | 'save' | 'keys';

type Press = Pick<KeyboardEvent, 'code' | 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>;

const WITH_CTRL: Record<string, KeyName> = { Space: 'listen', Slash: 'hint', BracketRight: 'skip' };
const ALONE: Record<string, KeyName> = { KeyR: 'again', KeyS: 'save', Digit1: 'right', Numpad1: 'right', Digit2: 'wrong', Numpad2: 'wrong', Enter: 'go', NumpadEnter: 'go' };

/** What a press means. By the place of the key, not its letter: a Vietnamese layout types "ơ" with "]". */
export function keyOf(e: Press, typing: boolean): KeyName | undefined {
  if (e.altKey || e.metaKey) return undefined;
  if (e.ctrlKey) return e.shiftKey ? undefined : WITH_CTRL[e.code];
  if (typing) return undefined;
  if (e.key === '?') return 'keys';
  return e.shiftKey ? undefined : ALONE[e.code];
}

export const KEY_ROWS: readonly (readonly [readonly string[], string])[] = [
  [['Enter'], 'Kiểm tra, rồi đi tiếp'],
  [['Ctrl', 'Space'], 'Nghe câu đúng'],
  [['Ctrl', '/'], 'Gợi ý'],
  [['Ctrl', ']'], 'Bỏ qua, xem đáp án, sang câu tiếp'],
  [['R'], 'Dịch lại'],
  [['S'], 'Lưu câu này, bấm lần nữa để bỏ'],
  [['1'], 'Mình dịch đúng'],
  [['2'], 'Mình dịch sai'],
  [['?'], 'Mở bảng này'],
];

const isTyping = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function useKeys(): void {
  useEffect(() => {
    let held = false;
    const down = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      const name = keyOf(e, isTyping(e.target));
      if (!name) return;
      // Enter on a button or a link presses that one, as everywhere
      if (name === 'go' && e.target instanceof Element && e.target.closest('button,a')) return;
      const button = document.querySelector<HTMLButtonElement>(`[data-key~="${name}"]`);
      if (!button && !e.ctrlKey) return;
      e.preventDefault();
      held = e.code === 'Space';
      if (!e.repeat) button?.click();
    };
    // Firefox presses the focused button when Space is let go
    const up = (e: KeyboardEvent) => {
      if (held && e.code === 'Space') e.preventDefault();
      if (e.code === 'Space') held = false;
    };
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    return () => {
      document.removeEventListener('keydown', down);
      document.removeEventListener('keyup', up);
    };
  }, []);
}
