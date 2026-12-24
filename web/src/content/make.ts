import type { Level, Passage, Sentence, Slip, Topic } from '../core/types';

type SlipRow = [wrong: string, right: string, topic: Topic, why: string];
/** One sentence of a passage: Vietnamese, the answer shown, other right answers (patterns), two hints, its structure, usual mistakes. */
export const s = (vi: string, model: string, also: string[], nudge: string, words: string, frame: string, ...slips: SlipRow[]): Sentence => ({
  vi,
  model,
  also,
  hints: [nudge, words],
  slips: slips.map(([wrong, right, topic, why]): Slip => ({ wrong: `{${wrong}}`, right, topic, why })),
  ...(frame ? { frame } : {}),
});
export const passage = (id: string, level: Level, title: string, ...sentences: Sentence[]): Passage => ({ id, title, level, sentences });
