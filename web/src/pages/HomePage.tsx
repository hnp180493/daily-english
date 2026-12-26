import { LISTENING_URL, listeningLeft } from '../core/listening';
import { currentPassage, dayPlan, find, lesson, session, startSession, untouched, type Found } from '../core/plan';
import { addDays, progress, type Progress } from '../core/progress';
import { settings } from '../core/settings';
import { LEVELS, THEMES, type Passage } from '../core/types';
import { Marked } from '../ui/bits';
import { Icon } from '../ui/Icon';
import { LessonCards, LevelNote, Levels, OwnCard, Themes } from '../ui/Lessons';
import { lessonLevels, passagesOf, useFilter, useLevel, useTheme } from '../ui/lessonView';
import { go } from '../ui/nav';
import { PassageText } from '../ui/PassageText';
import { useDay } from '../ui/useDay';

/** The day's session on top, and right under it every passage, to pick one freely. */
export default function HomePage() {
  const level = settings.use().level;
  return <main className="page home">{level ? <Day /> : <First />}<Pick /></main>;
}

function Pick() {
  const p = progress.use();
  const [level, pick] = useLevel();
  const [theme, setTheme] = useTheme();
  const [, setFilter] = useFilter();
  const all = passagesOf(level, theme);
  // the ones begun, then the ones not begun, then the finished ones
  const rank = { half: 0, new: 1, done: 2 };
  const first = all.map((x) => ({ x, r: rank[lesson(x, p).state] })).sort((a, b) => a.r - b.r).slice(0, 5).map((o) => o.x);
  return (
    <section className="pick">
      <h2>Chọn bài bạn thích</h2>
      <Levels value={level} onPick={pick} of={lessonLevels(p)} />
      <LevelNote level={level} />
      <Themes value={theme} onPick={setTheme} />
      <LessonCards list={first}><OwnCard /></LessonCards>
      {all.length > first.length && <div className="links"><a href="#/bai" onClick={() => setFilter('all')}>Xem cả {all.length} bài cấp {LEVELS[level].toLowerCase()}{theme !== 'all' && `, ${THEMES[theme].toLowerCase()}`}<Icon name="next" size={18} /></a></div>}
    </section>
  );
}

function Day() {
  const st = settings.use();
  const p = progress.use();
  const open = session.use();
  const day = useDay();
  if (!st.level) return null;

  const plan = dayPlan(st.level, st.perDay, p, day);
  const items = [...plan.review, ...plan.fresh, ...plan.short];
  const left = open && !untouched(open) ? open.items.slice(open.i) : [];
  const start = (title: string, list: string[]) => {
    startSession(title, '#/', list);
    go('#/dich');
  };
  const more = items.length || left.length ? null : dayPlan(st.level, st.perDay, p, day, true);
  const next = more ? [...more.fresh, ...more.short] : [];
  const parts = [plan.fresh.length && `${plan.fresh.length} câu mới`, plan.short.length && `${plan.short.length} câu ngắn`, plan.review.length && `${plan.review.length} câu ôn`].filter(Boolean).join(', ');
  const today = new Set(p.log.filter((t) => t.day === day).map((t) => t.id)).size;

  let job;
  let list = items;
  if (left.length) {
    list = left;
    job = <Job label={`Đang dịch dở, còn ${left.length} câu`} f={find(left[0])!} typed={open!.text} button="Dịch tiếp" note={open!.title} onGo={() => go('#/dich')} />;
  } else if (items.length) {
    const f = find(items[0])!;
    job = <Job label={today ? 'Câu tiếp theo' : plan.review.length ? 'Câu ôn đầu tiên hôm nay' : 'Câu đầu tiên hôm nay'} f={f} button="Bắt đầu dịch" note={`${items.length} câu: ${parts}`} onGo={() => start('Buổi hôm nay', items)} />;
  } else if (next.length) {
    list = next;
    job = (
      <section className="job">
        <h1>Xong phần hôm nay</h1>
        <p className="lead">{today > 0 && `Hôm nay bạn đã dịch ${today} câu. `}Còn sức thì dịch tiếp, không thì mai gặp lại.</p>
        <Listening day={day} />
        <div className="job-go"><button type="button" className="go" onClick={() => start('Dịch thêm', next)}>Dịch thêm {next.length} câu<Icon name="next" /></button></div>
      </section>
    );
  } else {
    job = (
      <section className="job">
        <h1>Bạn đã dịch hết các bài</h1>
        <p className="lead">Mẫu câu vẫn quay lại đều để ôn. Muốn dịch thêm thì dán đoạn của bạn vào.</p>
        <div className="job-go"><a className="go" href="#/cua-ban">Dịch đoạn của bạn<Icon name="next" /></a></div>
      </section>
    );
  }
  const passage = list.map((id) => find(id)?.passage).find(Boolean) ?? (list.length ? null : currentPassage(st.level, p));
  return (
    <div className="two hero">
      <div>{job}<Week p={p} /></div>
      {passage ? <Today passage={passage} p={p} list={list} /> : list.length > 1 && (
        <section className="panel"><h2>Mấy câu sau đó</h2><ul className="rows">{list.slice(1, 5).map((id) => <li key={id}>{find(id)!.sentence.vi}</li>)}</ul></section>
      )}
    </div>
  );
}

/** The day is done here: what waits in Daily Listening, when it is in use in this browser. */
function Listening({ day }: { day: string }) {
  const left = listeningLeft(day);
  if (left === null) return null;
  return <div className="links"><a href={LISTENING_URL}>{left ? `Daily Listening còn ${left} mục cần ôn` : 'Qua Daily Listening ôn phần nghe hôm nay'}<Icon name="next" size={18} /></a></div>;
}

/** The last seven days, today at the end: which ones had some translating. */
function Week({ p }: { p: Progress }) {
  const today = useDay();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const on = new Set(p.log.map((t) => t.day));
  const n = days.filter((d) => on.has(d)).length;
  if (!n) return null;
  const name = (d: string) => ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(`${d}T12:00`).getDay()];
  return <div className="week" role="img" aria-label={`Bảy ngày qua có ${n} ngày dịch`}>{days.map((d) => <span key={d} className={`${on.has(d) ? 'on' : ''}${d === today ? ' today' : ''}`}><i>{on.has(d) && <Icon name="done" size={16} />}</i>{name(d)}</span>)}</div>;
}

/** The next sentence itself, on the line it will be written on. */
function Job({ label, f, typed, button, note, onGo }: { label: string; f: Found; typed?: string; button: string; note: string; onGo: () => void }) {
  return (
    <section className="job">
      <p className="lead">{label}</p>
      <h1 className="say">{f.sentence.vi}</h1>
      <div className={typed ? 'line has' : 'line'} aria-hidden="true" onClick={onGo}>{typed || 'Dịch sang tiếng Anh'}</div>
      <div className="job-go"><button type="button" className="go" onClick={onGo}>{button}<Icon name="next" /></button><p className="muted">{note}</p></div>
    </section>
  );
}

function Today({ passage, p, list }: { passage: Passage; p: Progress; list: string[] }) {
  const at = (i: number) => `s:${passage.id}:${i}`;
  return (
    <section className="panel">
      <h2><a href={`#/bai/${passage.id}`}>{passage.title}</a></h2>
      <PassageText passage={passage} english={(i) => !!p.seen[at(i)] && !list.includes(at(i))} now={(i) => list.includes(at(i))} />
    </section>
  );
}

function First() {
  const start = () => {
    settings.set({ ...settings.get(), level: 1 });
    const x = dayPlan(1, settings.get().perDay, progress.get());
    startSession('Buổi hôm nay', '#/', [...x.review, ...x.fresh, ...x.short]);
    go('#/dich');
  };
  return (
    <div className="two even hero">
      <section className="job">
        <h1>Dịch tiếng Việt sang tiếng Anh, mỗi ngày vài câu</h1>
        <p className="lead">Toàn câu đời thường. Sai chỗ nào app chỉ ngay chỗ đó, rồi vài hôm sau cho bạn dịch lại, tới khi câu tự bật ra.</p>
        <div className="job-go"><button type="button" className="go" onClick={start}>Bắt đầu từ cấp dễ<Icon name="next" /></button><p className="muted">hoặc chọn bài ở dưới</p></div>
      </section>
      <figure className="demo">
        <p className="demo-vi">Mình quên khóa cửa rồi.</p>
        <Marked segs={[{ same: 'I forgot' }, { wrong: 'locking', right: 'to lock' }, { same: 'the door.' }]} />
        <figcaption><b lang="en">Forget to do</b> là quên nên chưa làm. <b lang="en">Forget doing</b> là quên rằng mình đã làm.</figcaption>
      </figure>
    </div>
  );
}
