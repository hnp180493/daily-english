let last = 0;
/** One press does one thing: a button that has just taken another's place waits 0.4 s. A key press is never held back. */
export const moved = (): void => void (last = performance.now());
export const tooSoon = (detail = 1): boolean => detail > 0 && performance.now() - last < 400;

let show: ((m: string) => void) | null = null;
export const toast = (m: string): void => show?.(m);
/** The one place that draws them (ui/bits.tsx Toasts). */
export const onToast = (f: typeof show): void => void (show = f);
