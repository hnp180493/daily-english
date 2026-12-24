import type { Passage } from '../core/types';

/** A passage turning into English: what is translated stands in English, what is next in Vietnamese, the rest waits in grey. */
export function PassageText({ passage, english, now }: { passage: Passage; english: (i: number) => boolean; now: (i: number) => boolean }) {
  return (
    <p className="turning">
      {passage.sentences.map((s, i) => (english(i) ? <span key={i} className="en" lang="en">{s.model} </span> : <span key={i} className={now(i) ? 'now' : undefined}>{s.vi} </span>))}
    </p>
  );
}
