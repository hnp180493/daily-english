import { FRAME_BY_ID, FRAMES } from '../content';
import { find } from '../core/plan';
import { addDays, dayOf, habits, progress, THINK_MIN, thinking, usableFrames } from '../core/progress';
import { LEVEL_IDS, LEVELS, TOPICS } from '../core/types';
import { RowLink, Rows } from '../ui/bits';

const sec = (n: number) => `${n.toFixed(1).replace('.', ',')} giây`;
export default function ProgressPage() {
  const p = progress.use();
  const day = dayOf();
  if (!p.log.length) return <main className="col home"><h1>Chưa có gì để xem</h1><p className="muted">Dịch buổi đầu tiên rồi quay lại đây.</p><a className="go" href="#/">Về Hôm nay</a></main>;
  const days = new Set(p.log.map((t) => t.day));
  const four = Array.from({ length: 28 }, (_, i) => addDays(day, i - 27));
  const active = four.filter((d) => days.has(d)).length;
  const usable = new Set(usableFrames(p));
  const met = FRAMES.filter((f) => p.cards[`f:${f.id}`]);
  const list = habits(p, day).slice(0, 5);
  const t = thinking(p, day);
  const example = (topic: string) => {
    const e = [...p.log].reverse().find((x) => x.topics?.some((k) => k === topic) && find(x.id));
    return e ? find(e.id)!.sentence.vi : '';
  };
  return (
    <main className="col page">
      <h1>{usable.size ? `${usable.size} mẫu câu bạn dùng được` : `Bạn đang tập ${met.length} mẫu câu`}</h1>
      <p className="muted">Một mẫu được tính là dùng được khi bạn dịch đúng nó trong câu mới, ở hai lần ôn khác ngày.</p>
      <Rows>
        {LEVEL_IDS.map((l) => ({ l, met: met.filter((f) => f.level === l), all: FRAMES.filter((f) => f.level === l).length })).filter((x) => x.met.length).map(({ l, met: m, all }) => (
          <li key={l}><span>{LEVELS[l]}</span><span>{[[m.filter((f) => usable.has(f.id)).length, 'dùng được'], [m.filter((f) => !usable.has(f.id)).length, 'đang tập']].filter(([n]) => n).map((x) => x.join(' ')).join(', ')}, trong {all} mẫu</span></li>
        ))}
      </Rows>
      <h2>Bật ra nhanh cỡ nào</h2>
      {t ? <p>Hai tuần nay bạn bắt đầu gõ câu ngắn sau khoảng <b>{sec(t.now)}</b>.{t.before !== undefined && ` Trước đó là ${sec(t.before)}.`}</p> : <p className="muted">Cần ít nhất {THINK_MIN} câu ngắn đúng, không gợi ý, trong hai tuần gần đây.</p>}
      <h2>Lỗi bạn hay mắc</h2>
      {list.length ? <Rows>{list.map((h) => <li key={h.topic}><span>{TOPICS[h.topic].label.replace(/^./, (c) => c.toUpperCase())}<small>{example(h.topic)}</small></span><span>{h.n} lần</span></li>)}</Rows> : <p className="muted">Chưa có lỗi nào lặp lại.</p>}
      <h2>Bốn tuần qua</h2>
      <p>{active} ngày có dịch.</p>
      <div className="days" aria-hidden="true">{four.map((d) => <i key={d} className={days.has(d) ? 'on' : ''} title={d} />)}</div>
      {usable.size > 0 && <><h2>Dùng được rồi</h2><Rows>{[...usable].flatMap((id) => FRAME_BY_ID.get(id) ?? []).map((f) => <RowLink key={f.id} href={`#/mau/${f.id}`} title={<b lang="en">{f.en}</b>} note={f.vi} />)}</Rows></>}
    </main>
  );
}
