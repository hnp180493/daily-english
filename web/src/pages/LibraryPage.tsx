import { useState } from 'react';
import { FRAME_BY_ID, FRAMES, PASSAGES } from '../content';
import { dropOwn, ownTexts } from '../core/ownText';
import { find, passageById, seenCount, sentenceIds, startSession } from '../core/plan';
import { progress, USABLE_STEP } from '../core/progress';
import { change, settings } from '../core/settings';
import { LEVEL_IDS, LEVELS, type Level, type Passage, type Sentence } from '../core/types';
import { Choice, Stars } from '../ui/bits';
import { Icon } from '../ui/Icon';
import { go } from '../ui/nav';

export default function LibraryPage({ tab }: { tab: 'bai' | 'mau' }) {
  const st = settings.use();
  const p = progress.use();
  const own = ownTexts.use();
  const [level, setLevel] = useState<Level>(st.level || 1);
  return (
    <main className="page">
      <header className="head">
        <h1>Kho bài</h1>
        <Choice label="Xem" value={tab} options={[['bai', 'Bài'], ['mau', 'Mẫu câu']]} onPick={(v) => go(`#/${v}`)} />
        <Choice label="Cấp" value={level} options={LEVEL_IDS.map((l) => [l, LEVELS[l]] as const)} onPick={setLevel} />
      </header>
      {level !== st.level && <p className="muted">Bạn đang học cấp {LEVELS[st.level || 1].toLowerCase()}. <button type="button" className="text" onClick={() => change({ level })}>Chuyển sang cấp {LEVELS[level].toLowerCase()}</button></p>}
      {tab === 'bai' ? (
        <>
          <ul className="cards">{PASSAGES.filter((x) => x.level === level).map((x) => <PassageCard key={x.id} x={x} n={seenCount(x, p)} />)}</ul>
          <h2>Đoạn của bạn</h2>
          <ul className="cards">
            {own.map((x) => <PassageCard key={x.id} x={x} n={seenCount(x, p)} />)}
            <li><a className="card new" href="#/cua-ban"><b><Icon name="add" />Thêm đoạn của bạn</b><span>Tin nhắn, email, chuyện kể: thứ bạn thật sự muốn nói được</span></a></li>
          </ul>
        </>
      ) : (
        <ul className="cards">
          {FRAMES.filter((f) => f.level === level).map((f) => {
            const c = p.cards[`f:${f.id}`];
            return <li key={f.id}><a className="card" href={`#/mau/${f.id}`}><b lang="en">{f.en}</b><span>{f.vi}</span>{c && <small className={c.step >= USABLE_STEP ? 'ok' : undefined}>{c.step >= USABLE_STEP ? 'Dùng được' : 'Đang tập'}</small>}</a></li>;
          })}
        </ul>
      )}
    </main>
  );
}

/** A passage by its first words: the title alone says little about what is in it. */
function PassageCard({ x, n }: { x: Passage; n: number }) {
  const all = x.sentences.length;
  return (
    <li>
      <a className="card" href={`#/bai/${x.id}`}>
        <b>{x.title}</b>
        <span className="start">{x.sentences.map((s) => s.vi).join(' ')}</span>
        <small className={n === all ? 'ok' : undefined}>{n === 0 ? `${all} câu` : n < all ? `Đã dịch ${n} trên ${all} câu` : 'Đã dịch xong'}</small>
        {n > 0 && n < all && <i className="meter" aria-hidden="true"><i style={{ width: `${(n / all) * 100}%` }} /></i>}
      </a>
    </li>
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
    dropOwn(x.id);
    go('#/bai');
  };
  return (
    <main className="page">
      <p className="path"><a href="#/bai">Kho bài</a>{x.own ? '' : `, cấp ${LEVELS[x.level].toLowerCase()}`}</p>
      <div className={frames.length ? 'two' : undefined}>
        <section>
          <h1>{x.title}</h1>
          <p className="read">{x.sentences.map((s) => s.vi).join(' ')}</p>
          <div className="job-go"><button type="button" className="go" onClick={start}>{done ? 'Dịch lại bài này' : `Dịch cả bài, ${x.sentences.length} câu`}<Icon name="next" /></button></div>
          {done && <details><summary>Xem câu mẫu</summary><Pairs list={x.sentences} /></details>}
          {x.own && <div className="links"><button type="button" onClick={drop}>Xóa đoạn này</button></div>}
        </section>
        {frames.length > 0 && <section className="panel"><h2>Mẫu câu trong bài</h2><ul className="rows">{frames.map((f) => <li key={f.id}><a href={`#/mau/${f.id}`}><b lang="en">{f.en}</b><small>{f.vi}</small></a></li>)}</ul></section>}
      </div>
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
    <main className="page">
      <p className="path"><a href="#/mau">Mẫu câu</a>, cấp {LEVELS[f.level].toLowerCase()}</p>
      <div className={met.length ? 'two' : undefined}>
        <section>
          <h1 className="say" lang="en">{f.en}</h1>
          <p className="read">{f.vi}</p>
          <p className="lead"><Stars text={f.note} /></p>
          <div className="job-go"><button type="button" className="go" onClick={start}>Tập {drills.length} câu ngắn<Icon name="next" /></button></div>
        </section>
        {met.length > 0 && <section className="panel"><h2>Câu bạn đã gặp</h2><Pairs list={met} /></section>}
      </div>
    </main>
  );
}

function Pairs({ list }: { list: readonly Sentence[] }) {
  return <ul className="rows">{list.map((s) => <li key={s.vi} className="pair"><span>{s.vi}</span><span className="en" lang="en">{s.model}</span></li>)}</ul>;
}

function Missing() {
  return <main className="page alone"><h1>Không thấy trang này</h1><p className="lead">Có thể nó đã bị xóa.</p><a className="go" href="#/bai">Về Kho bài</a></main>;
}
