let last = 0;
/** One press does one thing: a button that has just taken another's place waits 0.4 s. A key press is never held back. */
export const moved = (): void => void (last = performance.now());
export const tooSoon = (detail = 1): boolean => detail > 0 && performance.now() - last < 400;

let show: ((m: string) => void) | null = null;
let early = '';
/** Said before the page is drawn (a sign-in that failed, on the way back from Google), it waits for its place. */
export const toast = (m: string): void => (show ? show(m) : void (early = m));
/** The one place that draws them (ui/bits.tsx Toasts). */
export const onToast = (f: typeof show): void => {
  show = f;
  if (f && early) f(early);
  if (f) early = '';
};
