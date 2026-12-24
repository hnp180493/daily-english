import { useState } from 'react';
import { FRAME_BY_ID, FRAMES, PASSAGES } from '../content';
import { ownTexts } from '../core/ownText';
import { find, passageById, seenCount, sentenceIds, startSession } from '../core/plan';
import { progress, USABLE_STEP } from '../core/progress';
import { settings } from '../core/settings';
import { LEVEL_IDS, LEVELS, type Level, type Passage } from '../core/types';
import { Choice, RowLink, Rows, Stars } from '../ui/bits';
import { go } from '../ui/nav';

export default function LibraryPage({ tab }: { tab: 'bai' | 'mau' }) {
  const st = settings.use();
  const p = progress.use();
  const own = ownTexts.use();
  const [level, setLevel] = useState<Level>(st.level || 1);
  const state = (x: Passage) => {
    const n = seenCount(x, p);
    return n === 0 ? `${x.sentences.length} câu` : n < x.sentences.length ? `Dở ${n}/${x.sentences.length}` : 'Đã dịch';
  };
  return (
    <main className="col page">
      <h1>Kho bài</h1>
      <div className="bar">
        <Choice label="Xem" value={tab} options={[['bai', 'Bài'], ['mau', 'Mẫu câu']]} onPick={(v) => go(`#/${v}`)} />
        <Choice label="Cấp" value={level} options={LEVEL_IDS.map((l) => [l, LEVELS[l]] as const)} onPick={setLevel} />
      </div>
      {level !== st.level && <p className="muted">Bạn đang học cấp {LEVELS[st.level || 1].toLowerCase()}. <button type="button" className="text" onClick={() => settings.set({ ...st, level })}>Chuyển sang cấp {LEVELS[level].toLowerCase()}</button></p>}
      {tab === 'bai' ? (
        <>
          <Rows>{PASSAGES.filter((x) => x.level === level).map((x) => <RowLink key={x.id} href={`#/bai/${x.id}`} title={x.title} note={state(x)} />)}</Rows>
          <h2>Đoạn của bạn</h2>
          <Rows>
            {own.map((x) => <RowLink key={x.id} href={`#/bai/${x.id}`} title={x.title} note={state(x)} />)}
            <RowLink href="#/cua-ban" title="Thêm đoạn của bạn" />
          </Rows>
        </>
      ) : (
        <Rows>
          {FRAMES.filter((f) => f.level === level).map((f) => {
            const c = p.cards[`f:${f.id}`];
            return <RowLink key={f.id} href={`#/mau/${f.id}`} title={<b lang="en">{f.en}</b>} note={c ? (c.step >= USABLE_STEP ? 'Dùng được' : 'Đang tập') : undefined}><small>{f.vi}</small></RowLink>;
          })}
        </Rows>
      )}
    </main>
  );
}

export function PassagePage({ id }: { id: string }) {
  const p = progress.use();
  const x = passageById(id);
  if (!x) return <Missing />;
  const done = seenCount(x, p) === x.sentences.length;
  const frames = [...new Set(x.sentences.flatMap((s) => (s.frame ? [s.frame] : [])))].map((f) => FRAME_BY_ID.get(f)!);
  const start = () => {
    startSession(x.title, `#/bai/${x.id}`, sentenceIds(x));
    go('#/dich');
  };
  const drop = () => {
    if (!window.confirm(`Xóa đoạn “${x.title}”?`)) return;
    ownTexts.set(ownTexts.get().filter((o) => o.id !== x.id));
    go('#/bai');
  };
  return (
    <main className="col page">
      <p className="muted"><a href="#/bai">Kho bài</a>{x.own ? '' : `, cấp ${LEVELS[x.level].toLowerCase()}`}</p>
      <h1>{x.title}</h1>
      <p className="read">{x.sentences.map((s) => s.vi).join(' ')}</p>
      <button type="button" className="go" onClick={start}>{done ? 'Dịch lại bài này' : `Dịch cả bài, ${x.sentences.length} câu`}</button>
      {frames.length > 0 && <><h2>Mẫu câu trong bài</h2><Rows>{frames.map((f) => <RowLink key={f.id} href={`#/mau/${f.id}`} title={<b lang="en">{f.en}</b>} note={f.vi} />)}</Rows></>}
      {done && <details><summary>Xem câu mẫu</summary><Rows>{x.sentences.map((s) => <li key={s.vi} className="pair"><span>{s.vi}</span><span lang="en">{s.model}</span></li>)}</Rows></details>}
      {x.own && <div className="links"><button type="button" onClick={drop}>Xóa đoạn này</button></div>}
    </main>
  );
}

export function FramePage({ id }: { id: string }) {
  const p = progress.use();
  const f = FRAME_BY_ID.get(id);
  if (!f) return <Missing />;
  const drills = f.drills.map((_, i) => `f:${f.id}:${i}`);
  const met = [...PASSAGES.flatMap((x) => sentenceIds(x).filter((s) => find(s)?.frame?.id === f.id)), ...drills].filter((s) => p.seen[s]).map((s) => find(s)!.sentence);
  const start = () => {
    startSession(f.en, `#/mau/${f.id}`, drills);
    go('#/dich');
  };
  return (
    <main className="col page">
      <p className="muted"><a href="#/mau">Mẫu câu</a>, cấp {LEVELS[f.level].toLowerCase()}</p>
      <h1 lang="en">{f.en}</h1>
      <p className="read">{f.vi}</p>
      <p className="muted"><Stars text={f.note} /></p>
      <button type="button" className="go" onClick={start}>Tập {drills.length} câu ngắn</button>
      {met.length > 0 && <><h2>Câu bạn đã gặp</h2><Rows>{met.map((s) => <li key={s.vi} className="pair"><span>{s.vi}</span><span lang="en">{s.model}</span></li>)}</Rows></>}
    </main>
  );
}

function Missing() {
  return <main className="col page"><h1>Không thấy trang này</h1><p className="muted">Có thể nó đã bị xóa.</p><a className="go" href="#/bai">Về Kho bài</a></main>;
}
