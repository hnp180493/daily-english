import { isObject, stored } from './store';
import { LEVEL_IDS, type Level } from './types';

export type Theme = 'system' | 'light' | 'dark';
export const PER_DAY = [4, 6, 8] as const;
export interface Settings {
  theme: Theme;
  /** 0 = not chosen yet. */
  level: Level | 0;
  perDay: (typeof PER_DAY)[number];
  /** Wrong the first time, the learner gets one go at putting it right before the answer is shown. */
  fix: boolean;
  /** When one of these (not the theme) was last chosen: the later choice wins between two machines. The theme stays on its machine. */
  at: number;
}
export function cleanSettings(raw: unknown): Settings {
  const r = isObject(raw) ? raw : {};
  return {
    theme: r.theme === 'light' || r.theme === 'dark' ? r.theme : 'system',
    level: LEVEL_IDS.find((l) => l === r.level) ?? 0,
    perDay: PER_DAY.find((n) => n === r.perDay) ?? 4,
    fix: r.fix !== false,
    at: typeof r.at === 'number' && r.at > 0 ? r.at : 0,
  };
}
export const settings = stored<Settings>('settings', cleanSettings);
export const change = (x: Partial<Omit<Settings, 'at'>>): void => void settings.set({ ...settings.get(), ...x, ...('level' in x || 'perDay' in x || 'fix' in x ? { at: Date.now() } : {}) });
export function applyTheme(theme: Theme): void {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}
