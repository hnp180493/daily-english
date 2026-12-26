import { FRAME_BY_ID, FRAMES, PASSAGES } from '../content';
import { find, habitRound, levelLessons, startSession } from '../core/plan';
import { addDays, habits, progress, THINK_MIN, thinking, usableFrames, type Progress } from '../core/progress';
import { LEVEL_IDS, LEVELS, TOPICS, type Topic } from '../core/types';
import { LEVEL_ART } from '../ui/art';
import { Art, Icon } from '../ui/Icon';
import { lookAt, passagesOf } from '../ui/lessonView';
import { go } from '../ui/nav';
import { useDay } from '../ui/useDay';

/** The passages finished in each level; before the first one, what each level has. */
function ByLevel({ p }: { p: Progress }) {
  return (
    <ul className="scale">
      {LEVEL_IDS.map((l) => {
        const { all, done, half } = levelLessons(l, p);
        const text = [done && `xong ${done}`, half && `đang dở ${half}`].filter(Boolean).join(', ');
        return (
          <li key={l} className={`lvl${l}`}>
            <Art d={LEVEL_ART[l]} size={24} />
            <a href="#/bai" onClick={() => lookAt(l)}>
              <b>Cấp {LEVELS[l].toLowerCase()}</b><span>{text ? `${text}, trong ${all} bài` : `${all} bài`}</span>
              {text ? <i className="meter" aria-hidden="true"><i style={{ width: `${(done / all) * 100}%` }} /><i className="half" style={{ width: `${(half / all) * 100}%` }} /></i> : <small>{passagesOf(l).slice(0, 3).map((x) => x.title).join(', ')}…</small>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Before the first sentence: what there is to learn. */
function Before({ p }: { p: Progress }) {
  return (
    <main className="page">
      <div className="two">
        <section>
          <h1>{PASSAGES.length} bài và {FRAMES.length} mẫu câu đang chờ bạn</h1>
          <p className="lead">Dịch xong bài nào, bài đó được đánh dấu ở đây, kèm lỗi bạn hay mắc và những ngày bạn đã học.</p>
          <div className="job-go"><a className="go" href="#/">Chọn bài đầu tiên<Icon name="next" /></a></div>
          <ByLevel p={p} />
        </section>
        <section className="panel">
          <h2>Mẫu câu bạn sẽ dùng được</h2>
          <ul className="rows">{LEVEL_IDS.flatMap((l) => FRAMES.filter((f) => f.level === l).slice(0, 2)).map((f) => <li key={f.id}><a href={`#/mau/${f.id}`}><b lang="en">{f.en}</b><small>{f.vi}</small></a></li>)}</ul>
        </section>
      </div>
    </main>
  );
}

/** One kind of mistake: a click starts a short round on it, once there are enough sentences for one. */
function Habit({ topic, n, example, round }: { topic: Topic; n: number; example: string; round: string[] }) {
  const name = TOPICS[topic].label.replace(/^./, (c) => c.toUpperCase());
  const start = () => {
    startSession(name, '#/tien-do', round);
    go('#/dich');
  };
  const what = <span><b>{name}</b><small>{example}</small></span>;
  if (!round.length) return <li className="split">{what}<span>{n} lần</span></li>;
  return <li><button type="button" className="split" onClick={start}>{what}<span>{n} lần<span className="do">Tập {round.length} câu<Icon name="next" size={18} /></span></span></button></li>;
}

const sec = (n: number) => `${n.toFixed(1).replace('.', ',')} giây`;
export default function ProgressPage() {
  const p = progress.use();
  const day = useDay();
  if (!p.log.length) return <Before p={p} />;
  const count = new Map<string, number>();
  for (const t of p.log) count.set(t.day, (count.get(t.day) ?? 0) + 1);
  const four = Array.from({ length: 28 }, (_, i) => addDays(day, i - 27));
  const active = four.filter((d) => count.has(d)).length;
  const usable = new Set(usableFrames(p));
  const met = FRAMES.filter((f) => p.cards[`f:${f.id}`]);
  const good = met.filter((f) => usable.has(f.id)).length;
  const done = LEVEL_IDS.reduce((n, l) => n + levelLessons(l, p).done, 0);
  const list = habits(p, day).slice(0, 5);
  const t = thinking(p, day);
  const example = (topic: string) => {
    const e = [...p.log].reverse().find((x) => x.topics?.some((k) => k === topic) && find(x.id));
    return e ? find(e.id)!.sentence.vi : '';
  };
  const date = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
  return (
    <main className="page">
      <div className="two">
        <section>
          <h1>{done ? `Bạn đã dịch xong ${done} trên ${PASSAGES.length} bài` : `Bạn đã dịch ${Object.keys(p.seen).length} câu`}</h1>
          <ByLevel p={p} />
          {met.length > 0 && (
            <>
              <h2>Mẫu câu</h2>
              <ul className="scale one">
                <li>
                  <b>{good ? `${good} mẫu dùng được` : `${met.length} mẫu đang tập`}</b><span>{good > 0 && met.length > good ? `đang tập ${met.length - good}, ` : ''}trong {FRAMES.length} mẫu</span>
                  <i className="meter" aria-hidden="true"><i style={{ width: `${(good / FRAMES.length) * 100}%` }} /><i className="half" style={{ width: `${((met.length - good) / FRAMES.length) * 100}%` }} /></i>
                </li>
              </ul>
              <p className="muted">Dùng được là khi bạn dịch đúng mẫu đó trong câu mới, ở hai lần ôn khác ngày.</p>
            </>
          )}
          <h2>Lỗi bạn hay mắc</h2>
          {list.length ? <ul className="rows">{list.map((h) => <Habit key={h.topic} topic={h.topic} n={h.n} example={example(h.topic)} round={habitRound(p, h.topic)} />)}</ul> : <p className="muted">Chưa có lỗi nào lặp lại.</p>}
        </section>
        <section className="panel">
          <h2>Bốn tuần qua</h2>
          <p>{active} ngày có dịch.</p>
          <div className="days" role="img" aria-label={`${active} trên 28 ngày có dịch`}>{four.map((d) => <i key={d} className={!count.has(d) ? '' : count.get(d)! < 8 ? 'on' : 'on much'} title={`${date(d)}: ${count.get(d) ? `${count.get(d)} câu` : 'nghỉ'}`} />)}</div>
          <p className="ends" aria-hidden="true"><span>{date(four[0])}</span><span>Hôm nay</span></p>
          <h2>Bật ra nhanh cỡ nào</h2>
          {t ? <><p className="fig">{sec(t.now)}</p><p className="muted">từ lúc thấy câu ngắn tới lúc bạn bắt đầu gõ, hai tuần nay.{t.before !== undefined && ` Trước đó là ${sec(t.before)}.`}</p></> : <p className="muted">Cần ít nhất {THINK_MIN} câu ngắn đúng, không gợi ý, trong hai tuần gần đây.</p>}
        </section>
      </div>
      {usable.size > 0 && <><h2>Mẫu câu dùng được rồi</h2><ul className="cards">{[...usable].flatMap((id) => FRAME_BY_ID.get(id) ?? []).map((f) => <li key={f.id}><a className="card" href={`#/mau/${f.id}`}><b lang="en">{f.en}</b><span>{f.vi}</span></a></li>)}</ul></>}
    </main>
  );
}
