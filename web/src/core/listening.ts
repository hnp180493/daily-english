// Daily Listening (its old name, still in many comments here: Nghe Nối Âm), served by another repository under this site's
// address: where it is, and the one thing read of it. It leaves how much of its Ôn tập is left today in this browser
// (its src/core/dailyEnglish.ts); nothing of its is ever written here.
import { addDays, type Day } from './progress';
import { isObject, PREFIX } from './store';

/** The whole address, so it also works from localhost. */
export const LISTENING_URL = 'https://dailyenglish.qzz.io/english-listening/';

/** Items left there today; 0 = not opened yet today, but it was yesterday; null = nothing left, not in use, or another account's. */
export function parseListeningLeft(raw: unknown, today: Day, owner = ''): number | null {
  if (!isObject(raw) || raw.any !== true || (owner && raw.owner && raw.owner !== owner)) return null;
  if (raw.day === addDays(today, -1)) return 0;
  return raw.day === today && typeof raw.left === 'number' && raw.left > 0 ? Math.floor(raw.left) : null;
}
const read = (key: string): unknown => JSON.parse(globalThis.window?.localStorage.getItem(key) ?? 'null');
export function listeningLeft(today: Day): number | null {
  try {
    const mine = read(`${PREFIX}synced`); // whose progress this browser holds (./cloud/account)
    const owner = isObject(mine) && typeof mine.owner === 'string' ? mine.owner : '';
    return parseListeningLeft(read('nghe-noi-am:review-left'), today, owner);
  } catch {
    return null;
  }
}
