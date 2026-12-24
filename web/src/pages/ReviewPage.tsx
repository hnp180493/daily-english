import { FRAME_BY_ID } from '../content';
import { cardsToItems, find, startSession } from '../core/plan';
import { dayOf, daysBetween, dueIds, progress } from '../core/progress';
import { Rows } from '../ui/bits';
import { go } from '../ui/nav';

const ROUND = 10;
export default function ReviewPage() {
  const p = progress.use();
  const day = dayOf();
  const due = cardsToItems(dueIds(p, day), p);
  const later = Object.entries(p.cards).filter(([id, c]) => c.due > day && (id.startsWith('f:') ? FRAME_BY_ID.has(id.slice(2)) : find(id))).sort(([, a], [, b]) => a.due.localeCompare(b.due));
  const when = (d: string) => (daysBetween(day, d) === 1 ? 'Mai' : `${daysBetween(day, d)} ngày nữa`);
  const start = () => {
    startSession('Ôn tập', '#/on-tap', due.slice(0, ROUND));
    go('#/dich');
  };
  return (
    <main className="col home">
      {due.length ? (
        <><h1>{due.length} câu tới lúc ôn</h1><p className="muted">Mẫu câu quay lại trong một câu khác. Câu bạn từng sai quay lại y như cũ.</p><button type="button" className="go" onClick={start}>Ôn {Math.min(ROUND, due.length)} câu</button></>
      ) : later.length ? (
        <><h1>Chưa tới lúc ôn</h1><p className="muted">Lần ôn tới: {when(later[0][1].due).toLowerCase()}. Ôn đúng ngày thì nhớ lâu hơn ôn dồn.</p></>
      ) : (
        <><h1>Chưa có gì để ôn</h1><p className="muted">Câu sai và mẫu câu mới gặp sẽ tự vào đây.</p><a className="go" href="#/">Về Hôm nay</a></>
      )}
      {later.length > 0 && (
        <details><summary>Sắp quay lại</summary>
          <Rows>{later.slice(0, 40).map(([id, c]) => <li key={id}><span>{id.startsWith('f:') ? <b lang="en">{FRAME_BY_ID.get(id.slice(2))!.en}</b> : find(id)!.sentence.vi}</span><span>{when(c.due)}</span></li>)}</Rows>
        </details>
      )}
    </main>
  );
}
