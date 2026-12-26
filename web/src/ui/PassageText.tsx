import type { Passage } from '../core/types';

/** What pressing a sentence does. */
export interface Press {
  label: string;
  go: () => void;
}
/** A passage turning into English: what is translated stands in English, what is next in Vietnamese, the rest waits in grey. */
export function PassageText({ passage, english, now, press }: { passage: Passage; english: (i: number) => boolean; now: (i: number) => boolean; press?: (i: number) => Press | undefined }) {
  return (
    <p className="turning">
      {passage.sentences.map((s, i) => {
        const p = press?.(i);
        const does = p && {
          // no <button>: it cannot break across lines in the middle of a paragraph
          role: 'button', tabIndex: 0, title: p.label, onClick: p.go,
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            if (!e.repeat) p.go();
          },
        };
        return <span key={i}>{english(i) ? <span className="en" lang="en" {...does}>{s.model}</span> : <span className={now(i) ? 'now' : undefined} {...does}>{s.vi}</span>} </span>;
      })}
    </p>
  );
}
