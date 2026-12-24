import type { Passage } from '../core/types';
import { LEVEL1 } from './level1';
import { LEVEL2 } from './level2';
import { LEVEL3 } from './level3';
import { LEVEL4 } from './level4';
import { BY_THEME, withTheme } from './themes';

/** The passages in the order they are met. Ids are stored in learners' progress: never reuse or rename one. */
export const PASSAGES: readonly Passage[] = [...[...LEVEL1, ...LEVEL2, ...LEVEL3, ...LEVEL4].map(withTheme), ...BY_THEME];
export { FRAME_BY_ID, FRAMES } from './frames';
