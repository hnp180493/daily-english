import { FRAMES } from '../content';
import { dayPlan, session, startSession } from '../core/plan';
import { dayOf, habits, progress } from '../core/progress';
import { settings } from '../core/settings';
import { LEVEL_IDS, LEVELS, TOPICS, type Level } from '../core/types';
import { RowLink, Rows } from '../ui/bits';
import { go } from '../ui/nav';

const SAMPLES: Record<Level, string> = {
  1: 'I forgot to lock the door.',
  2: 'I ended up buying both.',
  3: 'I should have said something sooner.',
  4: "If I had known, I wouldn't have gone.",
};

export default function HomePage() {
  const st = settings.use();
  const p = progress.use();
  const open = session.use();
  if (!st.level) return <PickLevel />;

  const day = dayOf();
  const plan = dayPlan(st.level, st.perDay, p, day);
  const items = [...plan.review, ...plan.fresh, ...plan.short];
  const left = open && open.i < open.items.length ? open.items.length - open.i : 0;
  const start = (title: string, list: string[]) => {
    startSession(title, '#/', list);
    go('#/dich');
  };
  const more = items.length ? null : dayPlan(st.level, st.perDay, p, day, true);
  const next = more ? [...more.fresh, ...more.short] : [];
  const from = (x: typeof plan) => (x.passage ? <>Từ bài “{x.passage.title}”, cấp {LEVELS[x.passage.level].toLowerCase()}.</> : null);
  const parts = [plan.fresh.length && `${plan.fresh.length} câu mới`, plan.short.length && `${plan.short.length} câu ngắn`, plan.review.length && `${plan.review.length} câu ôn`].filter(Boolean).join(', ');

  const habit = habits(p, day).slice(0, 2).map((h) => TOPICS[h.topic].label).join(', ');
  return (
    <main className="col home">
      {left ? (
        <><h1>Còn {left} câu đang dịch dở</h1><p className="muted">{open!.title}</p><a className="go" href="#/dich">Dịch tiếp</a></>
      ) : items.length ? (
        <><h1>{items.length} câu tiếng Việt chờ bạn dịch</h1><p className="muted">{parts}. {from(plan)}</p><button type="button" className="go" onClick={() => start('Buổi hôm nay', items)}>Bắt đầu dịch</button></>
      ) : next.length ? (
        <><h1>Xong phần hôm nay</h1><p className="muted">Còn sức thì dịch tiếp. {from(more!)}</p><button type="button" className="go" onClick={() => start('Dịch thêm', next)}>Dịch thêm {next.length} câu</button></>
      ) : (
        <><h1>Bạn đã dịch hết các bài</h1><p className="muted">Mẫu câu vẫn quay lại đều để ôn. Muốn dịch thêm thì dán đoạn của bạn vào.</p><a className="go" href="#/cua-ban">Dịch đoạn của bạn</a></>
      )}
      <Rows>
        {habit && <RowLink href="#/tien-do" title="Lỗi bạn hay mắc" note={habit} />}
        <RowLink href="#/bai" title="Cấp đang học" note={`${LEVELS[st.level]}, đổi trong Kho bài`} />
        <RowLink href="#/cua-ban" title="Dịch đoạn của bạn" note="Dán tiếng Việt vào, app tách từng câu cho bạn dịch" />
      </Rows>
    </main>
  );
}

function PickLevel() {
  return (
    <main className="col home">
      <h1>Bạn bắt đầu từ cấp nào?</h1>
      <p className="muted">Mỗi ngày dịch vài câu tiếng Việt đời thường sang tiếng Anh, để mấy mẫu câu hay gặp bật ra không cần nghĩ. Chọn cấp có câu bạn thấy hơi khó. Đổi lại lúc nào cũng được.</p>
      <ul className="rows pick">
        {LEVEL_IDS.map((l) => (
          <li key={l}><button type="button" onClick={() => settings.set({ ...settings.get(), level: l })}><span>{LEVELS[l]}</span><span lang="en">{SAMPLES[l]}</span></button></li>
        ))}
      </ul>
      <p className="muted small">{FRAMES.length} mẫu câu, từ dễ tới rất khó.</p>
    </main>
  );
}
