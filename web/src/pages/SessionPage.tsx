// One Vietnamese sentence, one answer. The first grade of a sentence is the one that counts.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useAiStatus } from '../core/ai';
import { gradeWithAi } from '../core/aiGrade';
import { gradeLocally, sameWords } from '../core/grade';
import { find, session, type Entry, type Found, type Session } from '../core/plan';
import { dayOf, daysBetween, progress, record } from '../core/progress';
import { hush, say } from '../core/say';
import { TOPICS, type Grade, type Passage } from '../core/types';
import { Marked, Stars } from '../ui/bits';
import { Icon, type IconName } from '../ui/Icon';
import { go } from '../ui/nav';
import { PassageText } from '../ui/PassageText';
import { moved, toast, tooSoon } from '../ui/press';

/** Writes what a sentence ended as and goes to the next one. */
function leave(s: Session): void {
  const e = s.log[s.i];
  const f = find(s.items[s.i]);
  if (e && f) progress.set(record(progress.get(), { id: f.id, ok: e.ok, hint: e.hint, mine: e.mine, think: e.think, topics: e.topics, frame: f.sentence.frame }, dayOf()));
  session.set({ ...s, i: s.i + 1, text: '' });
}

export default function SessionPage() {
  const s = session.use();
  useEffect(() => {
    if (!s) go('#/');
  }, [s]);
  useEffect(() => hush, []);
  // came back to a sentence that was already graded: it is done
  const [graded] = useState(() => (s && s.i < s.items.length && s.log[s.i] ? s.i : -1));
  const stale = !!s && s.i === graded;
  useEffect(() => {
    const x = session.get();
    if (stale && x?.i === graded) leave(x);
  }, [stale, graded]);
  if (!s || stale) return null;
  return s.i >= s.items.length ? <End s={s} /> : <One key={s.i} s={s} f={find(s.items[s.i])!} />;
}

/** What of a passage stands in English by now: graded in this session, or on another day and not asked again here. */
const inEnglish = (s: Session, passage: Passage, seen: Record<string, unknown>) => (k: number): boolean => {
  const id = `s:${passage.id}:${k}`;
  const at = s.items.indexOf(id);
  return at < 0 ? !!seen[id] : at < s.i;
};

type Step = 'ask' | 'checking' | 'done' | 'skipped';

function One({ s, f }: { s: Session; f: Found }) {
  const q = f.sentence;
  const ai = useAiStatus().configured;
  const [step, setStep] = useState<Step>('ask');
  const [text, setText] = useState(s.text);
  const [hints, setHints] = useState(0);
  const [all, setAll] = useState(false);
  const [note, setNote] = useState('');
  const [grade, setGrade] = useState<Grade | null>(null);
  const [mine, setMine] = useState(false);
  const entry = s.log[s.i];
  const redo = !!entry;
  const [again, setAgain] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const shown = useRef(0);
  const think = useRef<number | undefined>(undefined);
  const asking = useRef<AbortController | null>(null);
  const lastOne = s.i === s.items.length - 1;
  const nextLabel = lastOne ? 'Xem kết quả' : 'Câu tiếp';

  const put = (e: Entry) => session.set({ ...session.get()!, log: session.get()!.log.map((x, k) => (k === s.i ? e : x)) });
  const next = () => {
    hush();
    leave(session.get()!);
  };

  const caret = useKeepCaretSeen(box);
  useLayoutEffect(() => {
    moved();
    window.scrollTo(0, 0);
    if (step === 'ask') {
      shown.current = performance.now();
      const a = box.current;
      a?.focus();
      a?.setSelectionRange(a.value.length, a.value.length);
    } else if (step !== 'checking') (page.current?.querySelector<HTMLElement>('.dock .go') ?? page.current?.querySelector<HTMLElement>('.dock button'))?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => () => asking.current?.abort(), []);

  async function check() {
    if (step !== 'ask') return;
    const typed = text.trim().replace(/\s+/g, ' ');
    if (!/[a-z0-9]/i.test(typed)) {
      box.current?.focus();
      setNote(hints < 2 ? 'Bạn chưa gõ gì. Chưa biết thì bấm Gợi ý.' : 'Bạn chưa gõ gì.');
      return;
    }
    const local = gradeLocally(q, typed);
    let g: Grade = local;
    if (!local.sure && ai) {
      setStep('checking');
      const c = (asking.current = new AbortController());
      try {
        g = await gradeWithAi(f, typed, c.signal);
      } catch (e) {
        if (c.signal.aborted) return;
        toast(`AI chưa chấm được: ${e instanceof Error ? e.message : 'lỗi lạ'}`);
      }
      if (c.signal.aborted) return;
    }
    if (g.verdict !== 'unsure') settle(g.verdict === 'ok', g);
    setGrade(g);
    setMine(false);
    setStep('done');
  }
  /** The first grade is the one that counts; later tries only add misses. */
  function settle(ok: boolean, g?: Grade) {
    const now = session.get()!.log[s.i];
    if (!now) put({ ok, hint: hints > 0, misses: ok ? 0 : 1, ...(think.current !== undefined && hints === 0 ? { think: think.current } : {}), topics: ok ? undefined : g?.mistakes.map((m) => m.topic) });
    else if (!ok) put({ ...now, misses: now.misses + 1 });
  }
  function skip() {
    if (redo) return next();
    put({ ok: false, hint: hints > 0, misses: 0, skipped: true });
    setStep('skipped');
  }
  function tryAgain() {
    setAgain(true);
    setText('');
    setHints(0);
    setAll(false);
    setNote('');
    setStep('ask');
  }
  function flip() {
    const on = !mine;
    setMine(on);
    if (!again) put({ ...entry!, ok: on, mine: on || undefined });
  }
  /** Nobody could tell: the learner compared and decides. */
  function judge(ok: boolean) {
    if (!entry) put({ ok, hint: hints > 0, misses: ok ? 0 : 1, ...(ok ? { mine: true } : {}) });
    next();
  }
  const type = (v: string) => {
    if (think.current === undefined && v.trim()) think.current = Math.round(performance.now() - shown.current);
    setText(v);
    setNote('');
    session.set({ ...session.get()!, text: v });
  };
  const speak = (t: string) => say(t) || toast('Trình duyệt này không đọc được.');

  const seen = progress.get().seen;
  const screen = (work: ReactNode, dock: ReactNode) => (
    <div className={f.passage ? 'sess has-side' : 'sess'} ref={page}>
      <header className="top">
        <a className="x" href={s.back} aria-label={`Thoát ${s.title}`}><Icon name="close" size={22} /><span className="cut">{s.title}</span></a>
        <div className="ticks" aria-hidden="true">{s.items.map((id, k) => <i key={id} className={k < s.i || (k === s.i && entry) ? 'on' : k === s.i ? 'at' : ''} />)}</div>
        <span className="muted count">{s.i + 1}/{s.items.length}</span>
      </header>
      <main className="body">
        <div className="work">{work}</div>
        {f.passage && <aside className="beside" aria-label="Cả đoạn"><h2>{f.passage.title}</h2><PassageText passage={f.passage} english={inEnglish(s, f.passage, seen)} now={(k) => k === f.index} /></aside>}
      </main>
      <div className="dock"><div className="dock-in">{dock}</div></div>
    </div>
  );

  if (step === 'ask' || step === 'checking') {
    const before = f.passage && f.index > 0 ? f.passage.sentences[f.index - 1].vi : '';
    const hintList = q.hints.filter(Boolean);
    const busy = step === 'checking';
    return screen(
      <>
            {all && f.passage
              ? <p className="para">{f.passage.sentences.map((x, k) => <span key={k}>{k === f.index ? <b>{x.vi}</b> : x.vi} </span>)}</p>
              : <><p className={f.short ? 'before' : 'before narrow-only'}>{f.short ? 'Câu ngắn, gõ nhanh' : before}</p><h1 className="say">{q.vi}</h1></>}
            <textarea ref={box} className="ans" rows={1} lang="en" spellCheck={false} autoCapitalize="sentences" autoComplete="off" autoCorrect="off" enterKeyHint="done" maxLength={400}
              aria-label="Bản dịch tiếng Anh" placeholder={again ? 'Dịch lại, không nhìn câu sửa' : 'Dịch sang tiếng Anh'} value={text} readOnly={busy}
              onChange={(e) => type(e.target.value)} onSelect={caret}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                if (!e.repeat && !tooSoon()) void check();
              }} />
            <p className="note" role="status">{busy ? 'AI đang chấm…' : note}</p>
            <div className="links">
              {hints < hintList.length && <button type="button" onClick={() => { setHints(hints + 1); setNote(''); }}><Icon name="hint" size={18} />{hints ? 'Gợi ý thêm' : 'Gợi ý'}</button>}
              {f.passage && <button type="button" className="narrow-only" onClick={() => setAll(!all)}>{all ? 'Thu gọn đoạn văn' : 'Xem cả đoạn'}</button>}
            </div>
            {hints > 0 && <div className="hint">{hintList.slice(0, hints).map((h) => <p key={h}><Stars text={h} /></p>)}</div>}
      </>,
      <>
        <button type="button" className="key" onClick={(e) => !tooSoon(e.detail) && (asking.current?.abort(), skip())}>Bỏ qua</button>
        <button type="button" className="go" aria-disabled={busy} onClick={(e) => !busy && !tooSoon(e.detail) && void check()}>{busy ? 'Đang chấm…' : 'Kiểm tra'}</button>
      </>,
    );
  }

  const goBtn = (l: string, f2: () => void, icon: IconName = 'next') => <button type="button" className="go" aria-describedby="verdict" onClick={(e) => !tooSoon(e.detail) && f2()}>{l}<Icon name={icon} /></button>;
  const key = (l: string, f2: () => void, icon?: IconName) => <button type="button" className="key" onClick={(e) => !tooSoon(e.detail) && f2()}>{icon && <Icon name={icon} />}{l}</button>;
  const head = (t: string, sub = '', c = '') => <h2 className={`verdict ${c}`} id="verdict"><span>{t}</span>{sub && <small>{sub}</small>}</h2>;
  const typed = text.trim();
  const frame = f.frame && (
    <div className="model"><span className="k">Mẫu câu</span><span><b lang="en">{f.frame.en}</b>: {f.frame.vi}{/[…?!.]$/.test(f.frame.vi) ? '' : '.'} {(step === 'skipped' || grade?.verdict !== 'ok') && <span className="muted"><Stars text={f.frame.note} /></span>}</span></div>
  );
  const model = (k: string) => <div className="model"><span className="k">{k}</span><span lang="en">{q.model}</span></div>;
  const secs = entry?.think !== undefined && f.short && !again ? Math.max(1, Math.round(entry.think / 1000)) : 0;
  const fixed = grade?.segs.map((x) => ('same' in x ? x.same : x.right)).filter(Boolean).join(' ') ?? '';
  let mid;
  let dock;
  if (step === 'skipped' || !grade) {
    mid = <>{head('Câu này bạn bỏ qua', 'Xem câu mẫu, lần ôn tới dịch lại.')}<p className="fix" lang="en">{q.model}</p>{frame}</>;
    dock = <>{key('Nghe', () => speak(q.model), 'say')}{goBtn(nextLabel, next)}</>;
  } else if (grade.verdict === 'ok') {
    const same = sameWords(typed, q.model);
    mid = (
      <>
        {head(again ? 'Lần này đúng rồi' : 'Đúng', secs && secs <= 60 ? `Bạn bắt đầu gõ sau ${secs} giây.` : same ? '' : 'Viết khác câu mẫu vẫn đúng.', 'ok')}
        <p className="fix" lang="en">{typed}</p>
        {!same && model('Cách nói khác')}
        {frame}
      </>
    );
    dock = <>{key('Nghe', () => speak(typed), 'say')}{goBtn(nextLabel, next)}</>;
  } else if (grade.verdict === 'bad') {
    mid = (
      <>
        {mine ? head('Tính là đúng theo ý bạn', again ? 'Lần đầu sai nên câu này vẫn quay lại ôn.' : 'Câu này quay lại đúng một lần nữa cho chắc.') : head(grade.head, grade.sub)}
        <Marked segs={grade.segs} />
        <ul className="errs">{grade.mistakes.map((m) => <li key={m.why}><span className="k">{TOPICS[m.topic].kind}</span><span><Stars text={m.why} /></span></li>)}</ul>
        {!sameWords(fixed, q.model) && model('Câu mẫu')}
        {frame}
        <div className="links"><button type="button" onClick={flip}>{mine ? 'Thôi, tính là sai' : 'Câu này đúng mà'}</button></div>
      </>
    );
    dock = (
      <>
        {key('Nghe', () => speak(fixed), 'say')}
        {mine ? goBtn(nextLabel, next) : (entry?.misses ?? 0) > 1 ? <>{key('Dịch lại', tryAgain)}{goBtn(nextLabel, next)}</> : <>{key(nextLabel, next)}{goBtn('Dịch lại', tryAgain, 'again')}</>}
      </>
    );
  } else {
    mid = <>{head(grade.head, grade.sub)}<Marked segs={grade.segs} />{!sameWords(fixed, q.model) && model('Câu mẫu')}{frame}</>;
    dock = <>{key('Mình dịch đúng', () => judge(true))}{key('Mình dịch sai', () => judge(false))}</>;
  }
  return screen(<><h1 className="asked">{q.vi}</h1>{mid}</>, dock);
}

function End({ s }: { s: Session }) {
  const button = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    moved();
    window.scrollTo(0, 0);
    button.current?.focus({ preventScroll: true });
  }, []);
  const p = progress.use();
  const day = dayOf();
  const n = s.items.length;
  const ok = s.log.filter((e) => e?.ok).length;
  const rows = s.items.flatMap((id, k) => {
    const e = s.log[k];
    const f = find(id);
    if (!e || !f || (e.ok && !e.hint && !e.mine)) return [];
    const topics = [...new Set(e.topics)].map((t) => TOPICS[t].label).join(', ');
    return [{ id, vi: f.sentence.vi, why: e.skipped ? 'Bỏ qua' : e.mine ? 'Bạn tự tính là đúng' : e.ok ? 'Đúng, có dùng gợi ý' : topics ? `Sai, cần nhớ: ${topics}` : 'Sai' }];
  });
  // when the first of these comes back: a sentence as itself, a short one through its structure
  const dues = rows.flatMap((r) => p.cards[r.id.startsWith('f:') ? r.id.split(':').slice(0, 2).join(':') : r.id]?.due ?? []).filter((d) => d > day).sort();
  const wait = dues.length ? daysBetween(day, dues[0]) : 0;
  const passages = [...new Set(s.items.flatMap((id) => find(id)?.passage ?? []))].slice(0, 2);
  return (
    <main className="page fin">
      <div className={passages.length ? 'two' : undefined}>
        <section>
          <h1>{ok === n ? `Đúng cả ${n} câu ngay lần đầu` : ok ? `${ok} trên ${n} câu đúng ngay lần đầu` : 'Chưa có câu nào đúng ngay lần đầu'}</h1>
          <p className="lead">{rows.length && wait ? `${wait === 1 ? 'Từ ngày mai' : `Sau ${wait} ngày`}, mấy câu dưới đây bắt đầu quay lại.` : 'Mẫu câu vừa gặp sẽ quay lại trong câu khác, để bạn nhớ lâu.'}</p>
          <div className="job-go"><a className="go" ref={button} href={s.back} onClick={() => session.set(null)}>Xong</a></div>
          {rows.length > 0 && <ul className="rows gap">{rows.map((r) => <li key={r.id}><b>{r.vi}</b><small>{r.why}</small></li>)}</ul>}
        </section>
        {passages.length > 0 && <section className="panel">{passages.map((x) => <div key={x.id}><h2>{x.title}</h2><PassageText passage={x} english={inEnglish(s, x, p.seen)} now={() => false} /></div>)}</section>}
      </div>
    </main>
  );
}

/** Scrolls until the line being typed is above the dock. */
function keepCaretSeen(a: HTMLTextAreaElement | null): void {
  const dock = document.querySelector('.dock');
  if (!a || !dock || document.activeElement !== a) return;
  if (!CSS.supports('field-sizing', 'content')) {
    a.style.height = 'auto';
    a.style.height = `${a.scrollHeight}px`;
  }
  const m = document.createElement('div');
  m.className = 'ans';
  m.style.cssText = `position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;margin:0;width:${a.clientWidth}px`;
  m.textContent = `${a.value.slice(0, a.selectionEnd)}\u200b`;
  a.after(m);
  const h = m.getBoundingClientRect().height;
  m.remove();
  const over = a.getBoundingClientRect().top + h + 10 - dock.getBoundingClientRect().top;
  if (over > 0) window.scrollBy(0, over);
}

/** The line being typed stays above the dock, also when a phone's keyboard covers half of the page. */
function useKeepCaretSeen(box: React.RefObject<HTMLTextAreaElement | null>): () => void {
  const caret = useCallback(() => keepCaretSeen(box.current), [box]);
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    // iPhone: Safari draws its keyboard over the page; the dock is lifted by what it covers
    const lift = () => {
      const c = !vv || vv.scale > 1.01 ? 0 : Math.round(window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty('--kb', `${c > 80 ? c : 0}px`);
    };
    const both = () => {
      lift();
      caret();
    };
    vv?.addEventListener('resize', both);
    vv?.addEventListener('scroll', lift);
    return () => {
      vv?.removeEventListener('resize', both);
      vv?.removeEventListener('scroll', lift);
      root.style.removeProperty('--kb');
    };
  }, [caret]);
  return caret;
}
