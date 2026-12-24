import { useEffect, useState, type ReactNode } from 'react';
import type { Seg } from '../core/types';
import { onToast } from './press';

/** "*take* là đem đi": what stands between stars is English and bold. */
export function Stars({ text }: { text: string }) {
  return text.split('*').map((t, i) => (i % 2 ? <b key={i} lang="en">{t}</b> : t));
}

/** The learner's sentence with what is wrong struck out and what belongs there beside it. */
export function Marked({ segs }: { segs: readonly Seg[] }) {
  return (
    <p className="fix" lang="en">
      {segs.map((s, i) =>
        'same' in s ? <span key={i}>{s.same} </span> : (
          <span key={i}>{s.wrong && <><del>{s.wrong}</del>{' '}</>}{s.right && <><ins>{s.right}</ins>{' '}</>}</span>
        ))}
    </p>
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
    const t = setTimeout(() => setM(''), 3200);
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

export function Rows({ children }: { children: ReactNode }) {
  return <ul className="rows">{children}</ul>;
}
export function RowLink({ href, title, note, children }: { href: string; title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return <li><a href={href}><span>{title}{children}</span>{note && <span>{note}</span>}</a></li>;
}
