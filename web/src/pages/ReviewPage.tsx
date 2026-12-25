import { FRAME_BY_ID } from '../content';
import { cardsToItems, find, startSession } from '../core/plan';
import { daysBetween, dueIds, progress } from '../core/progress';
import { Icon } from '../ui/Icon';
import { go } from '../ui/nav';
import { useDay } from '../ui/useDay';

const ROUND = 10;
export default function ReviewPage() {
  const p = progress.use();
  const day = useDay();
  const due = cardsToItems(dueIds(p, day), p);
  const when = (d: string) => (daysBetween(day, d) === 1 ? 'Mai' : `${daysBetween(day, d)} ngày nữa`);
  const later = new Map<string, string[]>();
  for (const [id, c] of Object.entries(p.cards).sort(([, a], [, b]) => a.due.localeCompare(b.due))) {
    if (c.due > day && (id.startsWith('f:') ? FRAME_BY_ID.has(id.slice(2)) : find(id))) later.set(c.due, [...(later.get(c.due) ?? []), id]);
  }
  const [first] = later.keys();
  const start = () => {
    startSession('Ôn tập', '#/on-tap', due.slice(0, ROUND));
    go('#/dich');
  };
  if (!due.length && !first) return <main className="page alone"><h1>Chưa có gì để ôn</h1><p className="lead">Câu sai và mẫu câu mới gặp sẽ tự vào đây.</p><a className="go" href="#/">Về Hôm nay</a></main>;
  return (
    <main className="page">
      <div className={first ? 'two' : undefined}>
        <section>
          {due.length ? (
            <>
              <h1>{due.length} câu tới lúc ôn</h1>
              <p className="lead">Mẫu câu quay lại trong một câu khác. Câu bạn từng sai quay lại y như cũ.</p>
              <div className="job-go"><button type="button" className="go" onClick={start}>Ôn {Math.min(ROUND, due.length)} câu<Icon name="next" /></button></div>
              <ul className="rows gap">{due.slice(0, ROUND).map((id) => <li key={id}>{find(id)!.sentence.vi}</li>)}</ul>
            </>
          ) : (
            <><h1>Chưa tới lúc ôn</h1><p className="lead">Lần ôn tới: {when(first).toLowerCase()}. Ôn đúng ngày thì nhớ lâu hơn ôn dồn.</p></>
          )}
        </section>
        {first && (
          <section className="panel">
            <h2>Sắp quay lại</h2>
            {[...later].slice(0, 8).map(([d, ids], i) => (
              <details key={d} open={i === 0 && ids.length <= 6}>
                <summary><b>{when(d)}</b><span>{ids.length} câu</span></summary>
                <ul className="rows">{ids.map((id) => <li key={id}>{id.startsWith('f:') ? <b lang="en">{FRAME_BY_ID.get(id.slice(2))!.en}</b> : find(id)!.sentence.vi}</li>)}</ul>
              </details>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
