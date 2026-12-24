import { FRAME_BY_ID, FRAMES } from '../content';
import { find } from '../core/plan';
import { addDays, dayOf, habits, progress, THINK_MIN, thinking, usableFrames } from '../core/progress';
import { LEVEL_IDS, LEVELS, TOPICS } from '../core/types';

const sec = (n: number) => `${n.toFixed(1).replace('.', ',')} giây`;
export default function ProgressPage() {
  const p = progress.use();
  const day = dayOf();
  if (!p.log.length) return <main className="page alone"><h1>Chưa có gì để xem</h1><p className="lead">Dịch buổi đầu tiên rồi quay lại đây.</p><a className="go" href="#/">Về Hôm nay</a></main>;
  const count = new Map<string, number>();
  for (const t of p.log) count.set(t.day, (count.get(t.day) ?? 0) + 1);
  const four = Array.from({ length: 28 }, (_, i) => addDays(day, i - 27));
  const active = four.filter((d) => count.has(d)).length;
  const usable = new Set(usableFrames(p));
  const met = FRAMES.filter((f) => p.cards[`f:${f.id}`]);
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
          <h1>{usable.size ? `${usable.size} mẫu câu bạn dùng được` : met.length ? `Bạn đang tập ${met.length} mẫu câu` : `Bạn đã dịch ${Object.keys(p.seen).length} câu`}</h1>
          <p className="lead">Một mẫu được tính là dùng được khi bạn dịch đúng nó trong câu mới, ở hai lần ôn khác ngày.</p>
          <ul className="scale">
            {LEVEL_IDS.map((l) => ({ l, met: met.filter((f) => f.level === l), all: FRAMES.filter((f) => f.level === l).length })).filter((x) => x.met.length).map(({ l, met: m, all }) => {
              const good = m.filter((f) => usable.has(f.id)).length;
              return (
                <li key={l}>
                  <b>{LEVELS[l]}</b><span>{[[good, 'dùng được'], [m.length - good, 'đang tập']].filter(([n]) => n).map((x) => x.join(' ')).join(', ')}, trong {all} mẫu</span>
                  <i className="meter" aria-hidden="true"><i style={{ width: `${(good / all) * 100}%` }} /><i className="half" style={{ width: `${((m.length - good) / all) * 100}%` }} /></i>
                </li>
              );
            })}
          </ul>
          <h2>Lỗi bạn hay mắc</h2>
          {list.length ? <ul className="rows">{list.map((h) => <li key={h.topic} className="split"><span><b>{TOPICS[h.topic].label.replace(/^./, (c) => c.toUpperCase())}</b><small>{example(h.topic)}</small></span><span>{h.n} lần</span></li>)}</ul> : <p className="muted">Chưa có lỗi nào lặp lại.</p>}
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
      {usable.size > 0 && <><h2>Dùng được rồi</h2><ul className="cards">{[...usable].flatMap((id) => FRAME_BY_ID.get(id) ?? []).map((f) => <li key={f.id}><a className="card" href={`#/mau/${f.id}`}><b lang="en">{f.en}</b><span>{f.vi}</span></a></li>)}</ul></>}
    </main>
  );
}
