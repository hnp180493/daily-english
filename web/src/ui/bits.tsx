import { useEffect, useState } from 'react';
import { mark, points, spots } from '../core/explain';
import { countText, diffWords } from '../core/grade';
import type { Said as SaidOf } from '../core/progress';
import { TOPICS, type Frame, type Grade, type Seg } from '../core/types';
import { Icon } from './Icon';
import { onToast } from './press';

/** "*take* là đem đi": what stands between stars is English and bold. */
export function Stars({ text }: { text: string }) {
  return text.split('*').map((t, i) => (i % 2 ? <b key={i} lang="en">{t}</b> : t));
}

/** The learner's sentence with what is wrong struck out and what belongs there beside it. */
export function Marked({ segs, small }: { segs: readonly Seg[]; small?: boolean }) {
  return (
    <p className={small ? 'said' : 'fix'} lang="en">
      {segs.map((s, i) =>
        'same' in s ? <span key={i}>{s.same} </span> : (
          <span key={i}>{s.wrong && <><del>{s.wrong}</del>{' '}</>}{s.right && <><ins>{s.right}</ins>{' '}</>}</span>
        ))}
    </p>
  );
}

/** What the learner wrote the last time, with what was wrong in it marked. */
export const Said = ({ of }: { of: SaidOf }) => <Marked small segs={of.fixed ? diffWords(of.said ?? '', of.fixed) : [{ same: of.said ?? '' }]} />;

/**
 * The corrections that have a reason: what was written, what belongs there, and why. One without a reason says nothing that the
 * marked sentence does not show already. While the AI is writing, the next reason has a place.
 */
export function Points({ grade, live }: { grade: Grade; live?: boolean }) {
  const { points: every, rest } = points(grade);
  const next = live ? every.find((p) => !p.reasons.length) : undefined;
  const list = every.filter((p) => p.reasons.length || p === next);
  if (!list.length && !rest.length) return null;
  return (
    <ul className="pts">
      {list.map((p, i) => (
        <li key={i}>
          <p className="swap" lang="en">
            {p.wrong ? <del>{p.wrong}</del> : <small lang="vi">Thêm</small>}
            {p.wrong && p.right && <span aria-hidden="true">→</span>}
            {p.right ? <ins>{p.right}</ins> : <small lang="vi">Bỏ</small>}
            {p.reasons[0] && <span className="kind" lang="vi">{TOPICS[p.reasons[0].topic].kind}</span>}
          </p>
          {p.reasons.map((m, k) => <p key={k} className="why"><Stars text={m.why} /></p>)}
          {!p.reasons.length && live && <p className="why wait" aria-label="Đang viết lý do"><i /><i /></p>}
        </li>
      ))}
      {rest.map((m, i) => <li key={`r${i}`}><p className="swap"><span className="kind">{TOPICS[m.topic].kind}</span></p><p className="why"><Stars text={m.why} /></p></li>)}
    </ul>
  );
}

/** Where a sentence is wrong and what kind of mistake it is, not what belongs there: the learner finds that alone. */
export function Spots({ grade, live, atLeast, id }: { grade: Grade; live: boolean; atLeast: boolean; id: string }) {
  const list = spots(grade);
  return (
    <div className="spots" id={id}>
      <h2>{live ? 'Có chỗ cần sửa' : atLeast ? `Có ít nhất ${list.length} chỗ sai` : countText(list.length)}, bạn thử tự sửa nha</h2>
      <ul>
        {list.map((s, i) => (
          <li key={i}>
            {s.wrong && <b lang="en">{s.wrong}</b>}
            {(!s.wrong || s.twice) && <span>{s.wrong ? 'sau ' : s.after ? 'thiếu chữ sau ' : 'thiếu chữ đầu câu'}{s.after && <b lang="en">{s.after}</b>}</span>}
            {s.topic && <small>{TOPICS[s.topic].label}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The sample sentence with its structure coloured in it, and what the structure means. */
export function Sample({ label, sentence, frame, note }: { label: string; sentence?: string; frame?: Frame; note?: boolean }) {
  if (!sentence && !frame) return null;
  return (
    <div className="sample">
      {sentence && <><h3>{label}</h3><p className="sample-en" lang="en">{frame ? mark(sentence, frame.en).map(([t, on], i) => (on ? <mark key={i}>{t}</mark> : t)) : sentence}</p></>}
      {frame && <p className="sample-frame"><b lang="en">{frame.en}</b><span>{frame.vi}</span></p>}
      {frame && note && <p className="muted"><Stars text={frame.note} /></p>}
    </div>
  );
}

export function Toasts() {
  const [m, setM] = useState('');
  useEffect(() => {
    onToast(setM);
    return () => onToast(null);
  }, []);
  useEffect(() => {
    if (!m) return;
    const t = setTimeout(() => setM(''), Math.max(3200, m.length * 75)); // a long message stays long enough to be read
    return () => clearTimeout(t);
  }, [m]);
  return <div className="toast" role="status" hidden={!m}>{m}</div>;
}

export function Choice<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}
    </div>
  );
}

/** The words of a button; while it works, three dots in their place, so the button keeps its size. */
export function Label({ busy, children }: { busy: boolean; children: string }) {
  return <span className={busy ? 'label busy' : 'label'}><span>{children}</span>{busy && <span className="dots" aria-hidden="true"><i /><i /><i /></span>}</span>;
}

/** What the AI is doing, under the box it reads. A slow answer gets a second line, so nobody thinks the app hangs. */
export function Thinking({ line, late }: { line: string; late: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 7000);
    return () => clearTimeout(t);
  }, []);
  return <span className="thinking"><Icon name="spark" size={18} /><span key={String(slow)}>{slow ? late : line}</span></span>;
}
