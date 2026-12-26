// One Vietnamese sentence, one answer. The first grade of a sentence is the one that counts.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useAiStatus } from '../core/ai';
import { gradeWithAi } from '../core/aiGrade';
import { caretOf, fixable, headOf, kept as keptOf, spots, usable } from '../core/explain';
import { diffWords, gradeLocally, rightText, samePlain, sameWords } from '../core/grade';
import { find, leave, lesson, resume, revisit, session, type Entry, type Found, type Session } from '../core/plan';
import { dayOf, daysBetween, progress } from '../core/progress';
import { hush, say } from '../core/say';
import { settings } from '../core/settings';
import { TOPICS, type Grade, type Passage } from '../core/types';
import { Label, Marked, Points, Said, Sample, Spots, Stars, Thinking } from '../ui/bits';
import { Icon, type IconName } from '../ui/Icon';
import { useKeys, type KeyName } from '../ui/keys';
import { KeysHelp } from '../ui/KeysHelp';
import { openLesson, passagesOf } from '../ui/lessonView';
import { PassageText, type Press } from '../ui/PassageText';
import { SaveButton } from '../ui/SaveButton';
import { moved, toast, tooSoon } from '../ui/press';

export default function SessionPage() {
  const s = session.use();
  useEffect(() => {
    if (!s) window.location.replace('#/'); // no entry in the history: Back must not lead here again
  }, [s]);
  useEffect(() => hush, []);
  // came back to a sentence that was already graded: it is done, unless its answer was not shown yet
  const [graded] = useState(() => (s && s.i < s.items.length && s.log[s.i] && !s.open ? s.i : -1));
  const [came] = useState(() => s?.items.join());
  const stale = !!s && s.i === graded && s.items.join() === came;
  useEffect(() => {
    const x = session.get();
    if (stale && x?.i === graded) leave(x);
  }, [stale, graded]);
  if (!s || stale) return null;
  return s.i >= s.items.length ? <End s={s} /> : <One key={`${s.at}-${s.i}`} s={s} f={find(s.items[s.i])!} />;
}

/** What of a passage stands in English by now: graded in this session, or on another day and not asked again here. */
const inEnglish = (s: Session, passage: Passage, seen: Record<string, unknown>) => (k: number): boolean => {
  const id = `s:${passage.id}:${k}`;
  const at = s.items.indexOf(id);
  return at < 0 ? !!seen[id] : at < s.i;
};

/** A sentence that stands in English is pressed to do it once more. */
const onceMore = (id: string): Press => ({ label: 'Bấm để dịch lại câu này', go: () => revisit(id) });

/** The key written on a button. The purple one has none: it is always Enter. */
const SHOWN: Partial<Record<KeyName, string>> = { listen: 'Ctrl Space', skip: 'Ctrl ]', again: 'R', right: '1', wrong: '2' };

/** Their sentence put right, kept with it. Nothing for what was no try at a translation. */
const fixOf = (g: Grade): string | undefined => (g.verdict === 'bad' && (g.segs.some((x) => 'same' in x) || g.mistakes.length > 0) ? rightText(g.segs) : undefined);

/** 'fix' = wrong the first time: the learner is told where and what kind, and has one go before the answer is shown. */
type Step = 'ask' | 'fix' | 'checking' | 'done' | 'skipped';
/** The app's own grade that is not sure of the whole sentence: what it put there need not be right. */
const unsure = (g: Grade): boolean => (g as Grade & { sure?: boolean }).sure === false;

function One({ s, f }: { s: Session; f: Found }) {
  const q = f.sentence;
  const ai = useAiStatus().configured;
  const [step, setStep] = useState<Step>(!s.open ? 'ask' : settings.get().fix ? 'fix' : 'done'); // turned off in between: the answer, at once
  const [text, setText] = useState(s.text);
  const [hints, setHints] = useState(s.hints ?? 0);
  const [all, setAll] = useState(false);
  const [note, setNote] = useState('');
  /** The first grade, once the learner was asked to put it right alone; `last` is then the grade of that second try. */
  const [first, setFirst] = useState<Grade | null>(s.open ?? null);
  const [last, setLast] = useState<{ grade: Grade; no: number } | null>(null);
  const grade = last?.grade ?? first;
  /** The sentence `grade` is about: the box may have changed since. */
  const [said, setSaid] = useState((s.open && s.log[s.i]?.said) ?? '');
  /** The verdict is on the screen, the AI is still writing its reasons: the numbers of those checks. */
  const [writing, setWriting] = useState<readonly number[]>([]);
  const checks = useRef(0);
  const live = last ? writing.includes(last.no) : writing.length > 0;
  const entry = s.log[s.i];
  const redo = !!entry;
  const [again, setAgain] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const shown = useRef(0);
  const caret0 = useRef(s.text.length);
  const think = useRef<number | undefined>(undefined);
  /** Two at most: the first try's reasons may still be coming while the second is graded. */
  const asking = useRef<AbortController[]>([]);
  const stop = () => {
    asking.current.forEach((c) => c.abort());
    asking.current = [];
  };
  /** The session itself, also while one of its sentences is done once more. */
  const main = s.under ?? s;
  const nextLabel = s.under ? 'Làm tiếp' : s.i === s.items.length - 1 ? 'Xem kết quả' : 'Câu tiếp';

  const put = (e: Entry) => session.set({ ...session.get()!, log: session.get()!.log.map((x, k) => (k === s.i ? { at: Date.now(), ...e } : x)) });
  const next = () => {
    hush();
    leave(session.get()!);
  };

  useKeys();
  const caret = useKeepCaretSeen(box);
  useLayoutEffect(() => {
    moved();
    window.scrollTo(0, 0);
    if (step === 'ask') {
      stop(); // pressed Dịch lại while the reasons were still coming
      shown.current = performance.now();
      const a = box.current;
      a?.focus();
      a?.setSelectionRange(a.value.length, a.value.length);
    } else if (step === 'fix') {
      // the caret waits behind the first place to put right
      box.current?.focus();
      box.current?.setSelectionRange(caret0.current, caret0.current);
    } else if (step !== 'checking') (page.current?.querySelector<HTMLElement>('.dock .go') ?? page.current?.querySelector<HTMLElement>('#verdict'))?.focus({ preventScroll: true });
  }, [step]);
  // the learner reads the places while the text under them moves down
  useLayoutEffect(() => {
    if (step === 'fix') caret();
  }, [step, first, note, caret]);
  // kept with the session: whoever leaves in the middle comes back to it
  useEffect(() => {
    const x = session.get();
    const open = first && (step === 'fix' || step === 'checking') ? first : undefined;
    if (x?.log[x.i] && x.items[x.i] === f.id && x.open !== open) session.set({ ...x, open });
  }, [step, first, f.id]);
  useEffect(() => stop, []);

  async function check() {
    if (step !== 'ask' && step !== 'fix') return;
    const typed = text.trim().replace(/\s+/g, ' ');
    if (!/[a-z0-9]/i.test(typed)) {
      box.current?.focus();
      setNote(first ? 'Bạn chưa gõ gì. Chưa biết thì bấm Xem đáp án.' : hints < 2 ? 'Bạn chưa gõ gì. Chưa biết thì bấm Gợi ý.' : 'Bạn chưa gõ gì.');
      return;
    }
    // what the first grade put there, when it is known to be right: written the same, it needs no AI
    const known = first && !unsure(first) ? rightText(first.segs) : '';
    const local = gradeLocally(q, typed);
    let g: Grade = known && !local.sure && samePlain(typed, known) ? { verdict: 'ok', head: 'Đúng', segs: [{ same: typed }], mistakes: [] } : local;
    if (first && g.verdict !== 'ok' && sameWords(typed, said)) {
      box.current?.focus();
      setNote('Câu vẫn như cũ. Bạn sửa rồi kiểm tra lại nha.');
      return;
    }
    const own = !!first;
    /** The grade that counts. */
    const once = !again && !own;
    const no = ++checks.current;
    let told = false;
    let fix = false;
    const show = (x: Grade) => {
      if (!told) {
        if (x.verdict !== 'unsure') settle(x.verdict === 'ok', typed, x);
        fix = once && settings.get().fix && fixable(x);
        if (fix) {
          setText(typed);
          caret0.current = caretOf(typed, x.segs);
        }
      } else if (x.verdict !== 'bad') fix = false; // the AI took it back
      told = true;
      // the second try is being graded, or is: only what was wrong in the first one is still filled in
      if (no !== checks.current) {
        if (x.verdict !== 'ok') return void (x.verdict === 'bad' && setFirst(x));
        stop(); // the first one was right after all
      }
      setSaid(typed);
      setLast(fix ? null : { grade: x, no });
      if (!own) setFirst(fix ? x : null);
      setStep((was) => (fix && was !== 'done' ? 'fix' : 'done'));
    };
    if (g === local && !local.sure && ai) {
      setStep('checking');
      const c = new AbortController();
      asking.current.push(c);
      try {
        g = await gradeWithAi(f, typed, c.signal, (part) => {
          if (c.signal.aborted) return;
          setWriting((w) => (w.includes(no) ? w : [...w, no]));
          show(part);
          // kept as they come: the learner may go on before the last one
          const e = session.get()?.log[s.i];
          if (once && e && !e.ok && part.mistakes.length > (e.topics?.length ?? 0)) put({ ...e, topics: part.mistakes.map((m) => m.topic) });
        });
      } catch (e) {
        if (c.signal.aborted) return;
        toast(`AI chưa chấm được: ${e instanceof Error ? e.message : 'lỗi lạ'}`);
      }
      if (c.signal.aborted) return;
    }
    // nobody could tell: their second try is compared with their own sentence put right, not with another one
    if (known && g.verdict === 'unsure') g = { ...g, segs: diffWords(typed, known) };
    const early = told;
    show(g);
    setWriting((w) => w.filter((x) => x !== no));
    // what kind of mistakes these were is only known at the end
    const now = session.get()?.log[s.i];
    if (early && once && now && !now.ok) put(g.verdict === 'ok' ? { ...now, ok: true, misses: 0, topics: undefined, fixed: undefined, self: undefined } : { ...now, topics: g.mistakes.map((m) => m.topic), fixed: fixOf(g) });
    // the AI took back what it said of the second try
    else if (early && own && now && !now.ok && g.verdict === 'ok') put({ ...now, misses: now.misses - 1, self: true });
  }
  /** The first grade is the one that counts; later tries only add misses. */
  function settle(ok: boolean, said: string, g: Grade) {
    const now = session.get()!.log[s.i];
    if (!now) put({ ok, hint: hints > 0, misses: ok ? 0 : 1, ...(think.current !== undefined && hints === 0 ? { think: think.current } : {}), topics: ok ? undefined : g.mistakes.map((m) => m.topic), said, fixed: fixOf(g) });
    else if (!ok) put({ ...now, misses: now.misses + 1 });
    else if (first) put({ ...now, self: true });
  }
  function skip() {
    if (redo) return next();
    put({ ok: false, hint: hints > 0, misses: 0, skipped: true, said: '' });
    setStep('skipped');
  }
  function tryAgain() {
    setWriting([]);
    setFirst(null);
    setAgain(true);
    setText('');
    setHints(0);
    setAll(false);
    setNote('');
    setStep('ask');
  }
  /** Nobody could tell: the learner compared and decides. */
  function judge(ok: boolean, fixed?: string) {
    if (!entry) put({ ok, hint: hints > 0, misses: ok ? 0 : 1, ...(ok ? { mine: true } : {}), said: text.trim().replace(/\s+/g, ' '), fixed });
    else if (ok && first) put({ ...entry, self: true });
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
  // right, or the sample was shown: the sentence turns to English in the passage at once
  const turned = step === 'skipped' || (step === 'done' && grade?.verdict === 'ok');
  const passageText = f.passage && (
    <PassageText passage={f.passage} now={(k) => k === f.index}
      english={(k) => (k === f.index ? turned : inEnglish(main, f.passage!, seen)(k))}
      press={(k) => {
        const id = `s:${f.passage!.id}:${k}`;
        if (s.under && k !== f.index && id === main.items[main.i]) return { label: 'Quay lại câu đang làm', go: resume };
        return (k === f.index ? turned : inEnglish(main, f.passage!, seen)(k)) ? onceMore(id) : undefined;
      }} />
  );
  const screen = (work: ReactNode, dock: ReactNode) => (
    <div className={f.passage ? 'sess has-side' : 'sess'} ref={page}>
      <header className="top">
        <a className="x" href={s.back} aria-label={`Thoát ${s.title}`}><Icon name="close" size={22} /><span className="cut">{s.title}</span></a>
        <div className="ticks" aria-hidden="true">{main.items.map((id, k) => <i key={id} className={k < main.i || (k === main.i && main.log[k]) ? 'on' : k === main.i ? 'at' : ''} />)}</div>
        <span className="muted count">{Math.min(main.i + 1, main.items.length)}/{main.items.length}</span>
        <KeysHelp />
      </header>
      <main className="body">
        <div className="work">{work}</div>
        {f.passage && <aside className="beside" aria-label="Cả đoạn"><h2>{f.passage.title}</h2>{passageText}</aside>}
      </main>
      <div className="dock"><div className="dock-in">{dock}</div></div>
    </div>
  );

  if (step === 'ask' || step === 'fix' || step === 'checking') {
    const before = f.passage && f.index > 0 ? f.passage.sentences[f.index - 1].vi : '';
    const hintList = q.hints.filter(Boolean);
    const busy = step === 'checking';
    return screen(
      <>
            {all && passageText
              ? passageText
              : <><p className={f.short || s.under ? 'before' : 'before narrow-only'}>{s.under ? 'Dịch lại câu này' : f.short ? 'Câu ngắn, gõ nhanh' : before}</p><h1 className="say">{q.vi}</h1></>}
            <p className="sr" role="status">{step === 'fix' && first && spots(first).map((x) => x.wrong || (x.after ? `thiếu chữ sau ${x.after}` : 'thiếu chữ đầu câu')).join(', ')}</p>
            {first && <Spots grade={first} live={live} atLeast={unsure(first)} id="spots" />}
            <textarea ref={box} className="ans" rows={1} lang="en" spellCheck={false} autoCapitalize="sentences" autoComplete="off" autoCorrect="off" enterKeyHint="done" maxLength={400}
              aria-label="Bản dịch tiếng Anh" aria-describedby={first ? 'spots' : undefined} placeholder={again ? 'Dịch lại, không nhìn câu sửa' : 'Dịch sang tiếng Anh'} value={text} readOnly={busy}
              onChange={(e) => type(e.target.value)} onSelect={caret}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                if (!e.repeat && !tooSoon()) void check();
              }} />
            <p className="note" role="status">{busy ? <Thinking line="AI đang đọc câu của bạn" late="Lâu hơn thường lệ, bạn chờ chút nha" /> : note}</p>
            {!busy && <div className="links">
              {!first && hints < hintList.length && <button type="button" data-key="hint" onClick={() => { session.set({ ...session.get()!, hints: hints + 1 }); setHints(hints + 1); setNote(''); }}><Icon name="hint" size={18} />{hints ? 'Gợi ý thêm' : 'Gợi ý'}<kbd aria-hidden="true">Ctrl /</kbd></button>}
              {f.passage && <button type="button" className="narrow-only" onClick={() => setAll(!all)}>{all ? 'Thu gọn đoạn văn' : 'Xem cả đoạn'}</button>}
            </div>}
            {hints > 0 && <div className="hint">{hintList.slice(0, hints).map((h) => <p key={h}><Stars text={h} /></p>)}</div>}
      </>,
      <>
        {first
          ? <button type="button" className="key" data-key="skip" onClick={(e) => !tooSoon(e.detail) && (busy && asking.current.pop()?.abort(), setStep('done'))}>Xem đáp án<kbd aria-hidden="true">Ctrl ]</kbd></button>
          : <button type="button" className="key" data-key="skip" onClick={(e) => !tooSoon(e.detail) && (stop(), s.under && !redo ? resume() : skip())}>{s.under && !redo ? 'Quay lại' : 'Bỏ qua'}<kbd aria-hidden="true">Ctrl ]</kbd></button>}
        <button type="button" className="go" data-key="go" aria-disabled={busy} onClick={(e) => !busy && !tooSoon(e.detail) && void check()}><Label busy={busy}>Kiểm tra</Label></button>
      </>,
    );
  }

  const goBtn = (l: string, f2: () => void, name: KeyName, icon: IconName = 'next') => <button type="button" className="go" data-key={`go ${name}`} aria-describedby="verdict" onClick={(e) => !tooSoon(e.detail) && f2()}>{l}<Icon name={icon} /></button>;
  const key = (l: string, f2: () => void, name: KeyName, icon?: IconName) => <button type="button" className="key" data-key={name} onClick={(e) => !tooSoon(e.detail) && f2()}>{icon && <Icon name={icon} />}{l}<kbd aria-hidden="true">{SHOWN[name]}</kbd></button>;
  const listen = (t: string) => key('Nghe', () => speak(t), 'listen', 'say');
  // right the first times it is asked for again, then the way on
  const redoOrNext = (entry?.misses ?? 0) > (first ? 2 : 1) ? <>{key('Dịch lại', tryAgain, 'again')}{goBtn(nextLabel, next, 'skip')}</> : <>{key(nextLabel, next, 'skip')}{goBtn('Dịch lại', tryAgain, 'again', 'again')}</>;
  const head = (t: string, sub = '', c: 'ok' | 'bad' | '' = '') => (
    <h2 className={`verdict ${c}`} id="verdict" tabIndex={-1}>{c && <i aria-hidden="true"><Icon name={c === 'ok' ? 'done' : 'fix'} size={22} /></i>}<span>{t}{sub && <small>{sub}</small>}</span></h2>
  );
  const typed = said;
  const secs = entry?.think !== undefined && f.short && !again && !first ? Math.max(1, Math.round(entry.think / 1000)) : 0;
  const fixed = grade ? rightText(grade.segs) : '';
  const sample = <Sample label="Câu mẫu" sentence={sameWords(fixed, q.model) ? undefined : q.model} frame={f.frame} note />;
  // keys hit at random, the Vietnamese copied: there is nothing to go through, and nothing to insist on
  const notATry = grade?.verdict === 'bad' && !live && !grade.mistakes.length && gradeLocally(q, typed).sure;
  const count = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const kept = grade ? keptOf(grade).kept : 0;
  let mid;
  let dock;
  if (step === 'skipped' || !grade) {
    mid = <>{head('Câu này bạn bỏ qua', 'Xem câu mẫu, lần ôn tới dịch lại.')}<Sample label="Câu mẫu" sentence={q.model} frame={f.frame} note /></>;
    dock = <>{listen(q.model)}{goBtn(nextLabel, next, 'skip')}</>;
  } else if (grade.verdict === 'ok') {
    const same = sameWords(typed, q.model);
    mid = (
      <>
        {head(again ? 'Lần này đúng rồi' : first ? 'Bạn tự sửa được rồi' : 'Đúng', secs && secs <= 60 ? `Bạn bắt đầu gõ sau ${secs} giây.` : same ? '' : 'Viết khác câu mẫu vẫn đúng.', 'ok')}
        <p className="fix" lang="en">{typed}</p>
        {first && (writing.length > 0 || first.mistakes.length > 0) && sameWords(typed, rightText(first.segs)) && <Points grade={first} live={writing.length > 0} />}
        <Sample label="Cách nói khác" sentence={same ? undefined : q.model} frame={f.frame} />
      </>
    );
    dock = <>{listen(typed)}{goBtn(nextLabel, next, 'skip')}</>;
  } else if (notATry) {
    mid = <>{head(grade.head, grade.sub, 'bad')}<p className="fix" lang="en"><del>{typed}</del></p><Sample label="Câu mẫu" sentence={q.model} frame={f.frame} note /></>;
    dock = <>{listen(q.model)}{redoOrNext}</>;
  } else if (grade.verdict === 'bad') {
    const sub = grade.sub ?? (usable(grade) ? `${usable(grade)} trên ${count(typed)} từ của bạn dùng được.` : '');
    mid = (
      <>
        {head(headOf(grade), sub, 'bad')}
        <Marked segs={grade.segs} />
        <Points grade={grade} live={live} />
        {sample}
      </>
    );
    dock = <>{listen(fixed)}{redoOrNext}</>;
  } else {
    const near = kept >= 0.7 * count(typed);
    // nobody knows that it is wrong: another wording than the sample's is not struck out
    mid = <>{head(grade.head, grade.sub)}{near ? <Marked segs={grade.segs} /> : <p className="fix" lang="en">{typed}</p>}{first && last && first.mistakes.length > 0 && <Points grade={first} />}<Sample label="Câu mẫu" sentence={q.model} frame={f.frame} note /><div className="links"><button type="button" data-key="listen" onClick={() => speak(q.model)}><Icon name="say" size={18} />Nghe câu mẫu<kbd aria-hidden="true">Ctrl Space</kbd></button></div></>;
    dock = <>{key('Mình dịch đúng', () => judge(true), 'right')}{key('Mình dịch sai', () => judge(false, near ? fixed : undefined), 'wrong')}</>;
  }
  return screen(<><div className="with-save"><h1 className="asked">{q.vi}</h1><SaveButton id={f.id} hot /></div>{mid}</>, dock);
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
    return [{ id, e, vi: f.sentence.vi, why: e.skipped ? 'Bỏ qua' : e.mine ? 'Bạn tự tính là đúng' : e.ok ? 'Đúng, có dùng gợi ý' : `${e.self ? 'Sai, rồi tự sửa được' : 'Sai'}${topics ? `${e.self ? '. Cần' : ', cần'} nhớ: ${topics}` : ''}` }];
  });
  // when the first of these comes back: a sentence as itself, a short one through its structure
  const dues = rows.flatMap((r) => p.cards[r.id.startsWith('f:') ? r.id.split(':').slice(0, 2).join(':') : r.id]?.due ?? []).filter((d) => d > day).sort();
  const wait = dues.length ? daysBetween(day, dues[0]) : 0;
  const passages = [...new Set(s.items.flatMap((id) => find(id)?.passage ?? []))].slice(0, 2);
  const mine = passages[0];
  // a passage picked freely leads to the next one of its level
  const then = s.back.startsWith('#/bai/') && mine && !mine.own ? passagesOf(mine.level).find((x) => x.id !== mine.id && lesson(x, p).state !== 'done') : undefined;
  return (
    <main className="page fin">
      <div className={passages.length ? 'two' : undefined}>
        <section>
          {ok > 0 && <div className="ring" style={{ '--of': ok / n } as React.CSSProperties} aria-hidden="true"><span><b>{ok}</b>/{n}</span></div>}
          <h1>{ok === n ? `Đúng cả ${n} câu ngay lần đầu` : ok ? `${ok} trên ${n} câu đúng ngay lần đầu` : 'Chưa có câu nào đúng ngay lần đầu'}</h1>
          <p className="lead">{rows.length && wait ? `${wait === 1 ? 'Từ ngày mai' : `Sau ${wait} ngày`}, mấy câu dưới đây bắt đầu quay lại.` : s.items.some((id) => find(id)?.sentence.frame || id.startsWith('f:')) ? 'Mẫu câu vừa gặp sẽ quay lại trong câu khác, để bạn nhớ lâu.' : 'Câu nào sai thì app mới cho ôn lại.'}</p>
          <div className="job-go"><a className="go" ref={button} href={s.back} onClick={() => session.set(null)}>Xong</a>{then && <button type="button" className="key" onClick={() => { session.set(null); openLesson(then); }}>Bài tiếp: <span className="cut">{then.title}</span></button>}</div>
          {rows.length > 0 && <ul className="rows gap">{rows.map((r) => <li key={r.id}><b>{r.vi}</b>{r.e.said && <Said of={r.e} />}<small>{r.why}</small></li>)}</ul>}
        </section>
        {passages.length > 0 && <section className="panel">{passages.map((x) => <div key={x.id}><div className="with-save"><h2>{x.title}</h2><SaveButton id={`p:${x.id}`} /></div><PassageText passage={x} english={inEnglish(s, x, p.seen)} now={() => false} press={(k) => (inEnglish(s, x, p.seen)(k) ? onceMore(`s:${x.id}:${k}`) : undefined)} /></div>)}</section>}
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
  const note = document.querySelector('.note:not(:empty)');
  const m = document.createElement('div');
  m.className = 'ans';
  m.style.cssText = `position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;margin:0;width:${a.clientWidth}px`;
  m.textContent = `${a.value.slice(0, a.selectionEnd)}\u200b`;
  a.after(m);
  const h = m.getBoundingClientRect().height;
  m.remove();
  const over = Math.max(a.getBoundingClientRect().top + h, note?.getBoundingClientRect().bottom ?? 0) + 10 - dock.getBoundingClientRect().top;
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
