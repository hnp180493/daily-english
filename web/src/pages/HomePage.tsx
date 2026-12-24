import { FRAMES } from '../content';
import { currentPassage, dayPlan, find, session, startSession, type Found } from '../core/plan';
import { dayOf, habits, progress, type Progress } from '../core/progress';
import { change, settings } from '../core/settings';
import { LEVEL_IDS, LEVELS, TOPICS, type Level, type Passage } from '../core/types';
import { Marked } from '../ui/bits';
import { Icon } from '../ui/Icon';
import { go } from '../ui/nav';
import { PassageText } from '../ui/PassageText';

/** One sentence of each level, for choosing: a structure and which of its short sentences. */
const SAMPLES: Record<Level, readonly [frame: string, drill: number]> = { 1: ['forget-to', 0], 2: ['end-up', 1], 3: ['should-have', 0], 4: ['if-had', 0] };

export default function HomePage() {
  const st = settings.use();
  const p = progress.use();
  const open = session.use();
  if (!st.level) return <PickLevel />;

  const day = dayOf();
  const plan = dayPlan(st.level, st.perDay, p, day);
  const items = [...plan.review, ...plan.fresh, ...plan.short];
  const left = open ? open.items.slice(open.i) : [];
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
    job = <Job label={plan.review.length ? 'Câu ôn đầu tiên hôm nay' : 'Câu đầu tiên hôm nay'} f={f} button="Bắt đầu dịch" note={`${items.length} câu: ${parts}`} onGo={() => start('Buổi hôm nay', items)} />;
  } else if (next.length) {
    list = next;
    job = (
      <section className="job">
        <h1>Xong phần hôm nay</h1>
        <p className="lead">{today > 0 && `Hôm nay bạn đã dịch ${today} câu. `}Còn sức thì dịch tiếp, không thì mai gặp lại.</p>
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
  const habit = habits(p, day).slice(0, 2).map((h) => TOPICS[h.topic].label).join(', ');
  return (
    <main className="page home">
      <div className="two">
        {job}
        {passage ? <Today passage={passage} p={p} list={list} /> : list.length > 1 && (
          <section className="panel"><h2>Mấy câu sau đó</h2><ul className="rows">{list.slice(1, 7).map((id) => <li key={id}>{find(id)!.sentence.vi}</li>)}</ul></section>
        )}
      </div>
      <ul className="doors">
        {habit && <li><a href="#/tien-do"><b>Lỗi bạn hay mắc</b><span>{habit}</span></a></li>}
        <li><a href="#/bai"><b>Cấp {LEVELS[st.level].toLowerCase()}</b><span>Đổi cấp hoặc chọn bài khác trong Kho bài</span></a></li>
        <li><a href="#/cua-ban"><b>Dịch đoạn của bạn</b><span>Dán tiếng Việt vào, app tách từng câu cho bạn dịch</span></a></li>
      </ul>
    </main>
  );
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

function PickLevel() {
  return (
    <main className="page home">
      <div className="two even">
        <section className="job">
          <h1>Dịch tiếng Việt sang tiếng Anh, mỗi ngày vài câu</h1>
          <p className="lead">Toàn câu đời thường. Sai chỗ nào app chỉ ngay chỗ đó, rồi vài hôm sau cho bạn dịch lại, tới khi câu tự bật ra.</p>
          <figure className="demo">
            <p className="demo-vi">Mình quên khóa cửa rồi.</p>
            <Marked segs={[{ same: 'I forgot' }, { wrong: 'locking', right: 'to lock' }, { same: 'the door.' }]} />
            <figcaption><b lang="en">Forget to do</b> là quên nên chưa làm. <b lang="en">Forget doing</b> là quên rằng mình đã làm.</figcaption>
          </figure>
        </section>
        <section>
          <h2 className="ask">Câu nào bạn thấy hơi khó?</h2>
          <p className="muted">Bấm vào câu đó để bắt đầu. Đổi cấp lúc nào cũng được.</p>
          <ul className="levels">
            {LEVEL_IDS.map((l) => {
              const [id, n] = SAMPLES[l];
              return <li key={l}><button type="button" onClick={() => change({ level: l })}><span>{LEVELS[l]}</span><b>{FRAMES.find((f) => f.id === id)!.drills[n].vi}</b><Icon name="next" /></button></li>;
            })}
          </ul>
        </section>
      </div>
    </main>
  );
}
