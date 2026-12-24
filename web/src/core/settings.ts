import { isObject, stored } from './store';
import { LEVEL_IDS, type Level } from './types';

export type Theme = 'system' | 'light' | 'dark';
export const PER_DAY = [4, 6, 8] as const;
export interface Settings {
  theme: Theme;
  /** 0 = not chosen yet. */
  level: Level | 0;
  perDay: (typeof PER_DAY)[number];
}
export const settings = stored<Settings>('settings', (raw) => {
  const r = isObject(raw) ? raw : {};
  return {
    theme: r.theme === 'light' || r.theme === 'dark' ? r.theme : 'system',
    level: LEVEL_IDS.find((l) => l === r.level) ?? 0,
    perDay: PER_DAY.find((n) => n === r.perDay) ?? 4,
  };
});
export function applyTheme(theme: Theme): void {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}
