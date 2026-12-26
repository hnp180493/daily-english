// What the learner keeps to look at again: a sentence by its own id ("s:di-tre:0", "f:forget-to:1"), a passage as "p:di-tre".
// Keeping a thing changes nothing in Ôn tập.
import { isObject, stored } from './store';

/** When it was kept, or taken out again (`off`): what one machine took out does not come back from another. */
export interface Mark {
  at: number;
  off?: true;
}
export type Saved = Record<string, Mark>;

export const cleanSaved = (raw: unknown): Saved =>
  Object.fromEntries(
    Object.entries(isObject(raw) ? raw : {}).flatMap(([id, m]): [string, Mark][] => (/^[sfp]:./.test(id) && isObject(m) && typeof m.at === 'number' && Number.isFinite(m.at) ? [[id, m.off === true ? { at: m.at, off: true } : { at: m.at }]] : [])),
  );
export const saved = stored<Saved>('saved', cleanSaved);

export const isSaved = (s: Saved, id: string): boolean => !!s[id] && !s[id].off;
/** What is kept, newest first. */
export const savedIds = (s: Saved): string[] => Object.keys(s).filter((id) => isSaved(s, id)).sort((a, b) => s[b].at - s[a].at || (a < b ? -1 : 1));

/** Keeps a thing, or takes it out when it is kept. Later than all this browser knows of it, also when a clock is behind. */
export function toggleSaved(id: string, now = Date.now()): void {
  const s = saved.get();
  const at = Math.max(now, (s[id]?.at ?? 0) + 1);
  saved.set({ ...s, [id]: isSaved(s, id) ? { at, off: true } : { at } });
}
