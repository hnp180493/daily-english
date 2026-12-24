// Choosing a passage: the four levels with how far the learner is in each, and the passages of one as cards. On Hôm nay and in Kho bài.
import type { ReactNode } from 'react';
import { FRAMES } from '../content';
import { lesson, type Lesson } from '../core/plan';
import { progress, type Progress } from '../core/progress';
import { change, settings } from '../core/settings';
import { LEVEL_IDS, LEVELS, type Level, type Passage } from '../core/types';
import { BOOK, LESSON_ART, LEVEL_ART, PEN } from './art';
import { Art, Icon } from './Icon';
import { openLesson } from './lessonView';

/** A sentence to tell each level by: a structure and which of its short sentences. */
const SAMPLES: Record<Level, readonly [frame: string, drill: number]> = { 1: ['forget-to', 0], 2: ['end-up', 1], 3: ['should-have', 0], 4: ['if-had', 0] };
/** The four levels. `of`: what is counted, how much of it is done, and the words for both. */
export function Levels({ value, onPick, of }: { value: Level; onPick: (l: Level) => void; of: (l: Level) => { all: number; done: number; text: string } }) {
  return (
    <div className="lv" role="group" aria-label="Cấp">
      {LEVEL_IDS.map((l) => {
        const { all, done, text } = of(l);
        return (
          <button key={l} type="button" className={`lvl${l}`} aria-pressed={l === value} onClick={() => onPick(l)}>
            <Art d={LEVEL_ART[l]} size={24} /><span><b>{LEVELS[l]}</b><small>{text}</small></span>
            {done > 0 && <i className="meter" aria-hidden="true"><i style={{ width: `${(done / all) * 100}%` }} /></i>}
          </button>
        );
      })}
    </div>
  );
}
/** What a level is like, and learning it every day when it is not the one being learned. */
export function LevelNote({ level }: { level: Level }) {
  const mine = settings.use().level;
  const [id, n] = SAMPLES[level];
  const s = FRAMES.find((f) => f.id === id)?.drills[n];
  return (
    <p className="lv-note">
      {s && <>Câu cỡ như “{s.vi.replace(/\.$/, '')}”. </>}
      {mine > 0 && mine !== level && <button type="button" className="text" onClick={() => change({ level })}>Học cấp này mỗi ngày</button>}
    </p>
  );
}

/** Where the learner stands in a passage, in words. */
export function Stand({ l }: { l: Lesson }) {
  if (l.state === 'new') return <>{l.all} câu</>;
  if (l.state === 'half') return <><b>Đang dở</b>, tới câu {Math.min(l.seen + 1, l.all)}/{l.all}</>;
  return <><span className="ok">Đã xong</span>, {l.ok ? `lần gần nhất đúng ${l.ok}/${l.all} câu` : 'lần gần nhất chưa đúng câu nào'}</>;
}

/** A passage by its first words: the title alone says little about what is in it. A finished one opens on its own page, the others go straight to translating. */
export function LessonCard({ x, p }: { x: Passage; p: Progress }) {
  const l = lesson(x, p);
  const inside = (
    <>
      <span className="top-line"><Art d={x.own ? PEN : (LESSON_ART[x.id] ?? BOOK)} /><b>{x.title}</b>{l.state === 'done' && <i className="tick" aria-hidden="true"><Icon name="done" size={16} /></i>}</span>
      <span className="start">{x.sentences.map((s) => s.vi).join(' ')}</span>
      <small className="stand"><Stand l={l} /></small>
      {l.state === 'half' && <i className="meter" aria-hidden="true"><i style={{ width: `${(l.seen / l.all) * 100}%` }} /></i>}
    </>
  );
  const look = `card lvl${x.own ? 0 : x.level} is-${l.state}`;
  return <li>{l.state === 'done' ? <a className={look} href={`#/bai/${x.id}`}>{inside}</a> : <button type="button" className={look} onClick={() => openLesson(x)}>{inside}</button>}</li>;
}
export function LessonCards({ list, children }: { list: readonly Passage[]; children?: ReactNode }) {
  const p = progress.use();
  return <ul className="cards">{list.map((x) => <LessonCard key={x.id} x={x} p={p} />)}{children}</ul>;
}
export const OwnCard = () => <li><a className="card new" href="#/cua-ban"><span className="top-line"><Art d={PEN} /><b>Dịch đoạn của bạn</b></span><span>Tin nhắn, email, chuyện kể: thứ bạn thật sự muốn nói được</span></a></li>;
