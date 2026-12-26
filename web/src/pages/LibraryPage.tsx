import { useEffect } from 'react';
import { FRAME_BY_ID, FRAMES, PASSAGES } from '../content';
import { dropOwn, ownTexts } from '../core/ownText';
import { find, lesson, passageById, sentenceIds, session, startLesson, startSession } from '../core/plan';
import { progress, USABLE_STEP } from '../core/progress';
import { hush, say } from '../core/say';
import { LEVEL_IDS, LEVELS, THEMES, type Level, type Passage, type Theme } from '../core/types';
import { Choice, Said, Stars } from '../ui/bits';
import { Icon } from '../ui/Icon';
import { LessonCards, LevelNote, Levels, OwnCard, Stand, Themes } from '../ui/Lessons';
import { FILTERS, lessonLevels, openLesson, passagesOf, useFilter, useLevel, useTheme, type Filter } from '../ui/lessonView';
import { go } from '../ui/nav';
import { toast } from '../ui/press';

export default function LibraryPage({ tab }: { tab: 'bai' | 'mau' }) {
  const p = progress.use();
  const own = ownTexts.use();
  const [level, pick] = useLevel();
  const [filter, setFilter] = useFilter();
  const [theme, setTheme] = useTheme();
  const frames = FRAMES.filter((f) => f.level === level);
  const fits = (x: Passage) => filter === 'all' || lesson(x, p).state === filter;
  const list = passagesOf(level, theme).filter(fits);
  const mine = own.filter(fits);
  const step = (id: string) => p.cards[`f:${id}`]?.step ?? -1;
  const frameLevels = (l: Level) => {
    const of = FRAMES.filter((f) => f.level === l);
    const done = of.filter((f) => step(f.id) >= USABLE_STEP).length;
    return { all: of.length, done, text: done ? `Dùng được ${done}/${of.length}` : `${of.length} mẫu` };
  };
  return (
    <main className="page">
      <header className="head">
        <h1>Kho bài</h1>
        <Choice label="Xem" value={tab} options={[['bai', 'Bài'], ['mau', 'Mẫu câu']]} onPick={(v) => go(`#/${v}`)} />
      </header>
      <Levels value={level} onPick={pick} of={tab === 'bai' ? lessonLevels(p) : frameLevels} />
      <LevelNote level={level} />
      {tab === 'bai' ? (
        <>
          <Themes value={theme} onPick={setTheme} />
          <Choice label="Lọc bài" value={filter} options={FILTERS} onPick={setFilter} />
          {list.length ? <LessonCards list={list} /> : <None filter={filter} level={level} theme={theme} pick={pick} />}
          {(mine.length > 0 || filter === 'all') && <><h2>Đoạn của bạn</h2><LessonCards list={mine}>{filter === 'all' && <OwnCard />}</LessonCards></>}
        </>
      ) : (
        <ul className="cards">
          {frames.map((f) => <li key={f.id}><a className="card" href={`#/mau/${f.id}`}><b lang="en">{f.en}</b><span>{f.vi}</span>{step(f.id) >= 0 && <small className={step(f.id) >= USABLE_STEP ? 'ok' : undefined}>{step(f.id) >= USABLE_STEP ? 'Dùng được' : 'Đang tập'}</small>}</a></li>)}
        </ul>
      )}
    </main>
  );
}

/** Nothing in this level fits the filter: which levels do have some. */
function None({ filter, level, theme, pick }: { filter: Filter; level: Level; theme: Theme | 'all'; pick: (l: Level) => void }) {
  const p = progress.use();
  const what = [theme !== 'all' && `về ${THEMES[theme].toLowerCase()}`, filter !== 'all' && FILTERS.find(([f]) => f === filter)![1].toLowerCase()].filter(Boolean).join(' ');
  const others = LEVEL_IDS.map((l) => ({ l, n: passagesOf(l, theme).filter((x) => filter === 'all' || lesson(x, p).state === filter).length })).filter((o) => o.l !== level && o.n);
  return (
    <div className="none">
      <p>Cấp {LEVELS[level].toLowerCase()} không có bài nào {what}.</p>
      {others.length > 0 && <div className="links">{others.map(({ l, n }) => <button key={l} type="button" onClick={() => { pick(l); document.querySelector<HTMLElement>(`.lv button:nth-child(${l})`)?.focus(); }}>{n} bài ở cấp {LEVELS[l].toLowerCase()}<Icon name="next" size={18} /></button>)}</div>}
    </div>
  );
}

export function PassagePage({ id }: { id: string }) {
  const p = progress.use();
  useEffect(() => hush, []);
  const x = passageById(id);
  if (!x) return <Missing />;
  const l = lesson(x, p);
  const frames = [...new Set(x.sentences.flatMap((s) => (s.frame ? [s.frame] : [])))].flatMap((f) => FRAME_BY_ID.get(f) ?? []);
  const wrong = sentenceIds(x).filter((id) => p.seen[id] && !p.seen[id].ok);
  const again = (list?: string[]) => {
    if (list) startSession(x.title, `#/bai/${x.id}`, list);
    else startLesson(x, true);
    go('#/dich');
  };
  const drop = () => {
    if (!window.confirm(`Xóa đoạn “${x.title}”?`)) return;
    dropOwn(x.id);
    if (session.get()?.items.some((s) => !find(s))) session.set(null);
    go('#/bai');
  };
  return (
    <main className="page">
      <p className="path"><a href="#/bai">Kho bài</a>{x.own ? '' : `, cấp ${LEVELS[x.level].toLowerCase()}${x.theme ? `, ${THEMES[x.theme].toLowerCase()}` : ''}`}</p>
      <div className={frames.length ? 'two' : undefined}>
        <section>
          <h1>{x.title}</h1>
          {l.state !== 'new' && <p className="stand big"><Stand l={l} /></p>}
          <p className="read">{x.sentences.map((s) => s.vi).join(' ')}</p>
          <div className="job-go">
            {l.state === 'done' ? <button type="button" className="go" onClick={() => again()}>Dịch lại bài này<Icon name="again" /></button> : <button type="button" className="go" onClick={() => openLesson(x)}>{l.state === 'half' ? `Dịch tiếp ${l.left.length} câu` : `Dịch bài này, ${l.all} câu`}<Icon name="next" /></button>}
            <div className="links tight">
              {l.state === 'done' && <button type="button" onClick={() => say(...x.sentences.map((s) => s.model)) || toast('Trình duyệt này không đọc được.')}><Icon name="say" size={18} />Nghe cả đoạn</button>}
              {l.state === 'done' && wrong.length > 0 && wrong.length < l.all && <button type="button" onClick={() => again(wrong)}>Chỉ dịch lại {wrong.length} câu sai</button>}
              {l.state === 'half' && <button type="button" onClick={() => again()}>Dịch lại từ đầu</button>}
            </div>
          </div>
          {l.state === 'done' && <details><summary>{sentenceIds(x).some((s) => p.seen[s]?.said || p.seen[s]?.first) ? 'Xem lại bạn đã dịch gì' : 'Xem câu mẫu'}</summary><Pairs ids={sentenceIds(x)} last /></details>}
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
  const met = [...PASSAGES.flatMap((x) => sentenceIds(x).filter((s) => find(s)?.frame?.id === f.id)), ...drills].filter((s) => p.seen[s]);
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
        {met.length > 0 && <section className="panel"><h2>Câu bạn đã gặp</h2><Pairs ids={met} /></section>}
      </div>
    </main>
  );
}

/** Sentences with their samples; `last`: and what the learner wrote for each, the last time and (when it was other words) the first. */
function Pairs({ ids, last }: { ids: readonly string[]; last?: boolean }) {
  const { seen } = progress.use();
  return (
    <ul className="rows">
      {ids.map((id) => {
        const { vi, model } = find(id)!.sentence;
        const s = last ? seen[id] : undefined;
        const first = s?.first && s.first.said !== s.said ? s.first : undefined;
        return (
          <li key={id} className="pair">
            <span>{vi}</span>
            {s?.said || first ? (
              <dl>
                {first && <><dt>Lần đầu</dt><dd><Said of={first} /></dd></>}
                {s?.said && <><dt>{first ? 'Gần nhất' : 'Bạn dịch'}</dt><dd><Said of={s} /></dd></>}
                <dt>Câu mẫu</dt><dd className="en" lang="en">{model}</dd>
              </dl>
            ) : <span className="en" lang="en">{model}</span>}
            {s && !s.ok && !s.fixed && <small className="bad">{s.said === '' ? 'Lần gần nhất bạn bỏ qua' : 'Lần gần nhất bạn dịch sai'}</small>}
          </li>
        );
      })}
    </ul>
  );
}

function Missing() {
  return <main className="page alone"><h1>Không thấy trang này</h1><p className="lead">Có thể nó đã bị xóa.</p><a className="go" href="#/bai">Về Kho bài</a></main>;
}
