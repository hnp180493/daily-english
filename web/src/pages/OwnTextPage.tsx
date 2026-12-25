import { useEffect, useRef, useState } from 'react';
import { NO_TEXT_PROVIDER, useAiConfig, useAiStatus } from '../core/ai';
import { cutSentences, makeOwnText, OWN_MAX_CHARS, OWN_MAX_SENTENCES, ownTexts } from '../core/ownText';
import { stored } from '../core/store';
import { Label, Thinking } from '../ui/bits';
import { go } from '../ui/nav';

const draft = stored<string>('own-draft', (r) => (typeof r === 'string' ? r : ''));

export default function OwnTextPage() {
  const ai = useAiStatus().configured;
  const config = useAiConfig();
  const off = config.defaultTextProvider === NO_TEXT_PROVIDER && config.providers.length > 0;
  const text = draft.use();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => asking.current?.abort(), []);
  const n = cutSentences(text).length;

  async function make() {
    if (busy) return;
    if (!n) return setError('Bạn chưa dán gì vào.');
    if (n > OWN_MAX_SENTENCES) return setError(`Đoạn này ${n} câu, mỗi lần tối đa ${OWN_MAX_SENTENCES} câu. Bạn cắt bớt nha.`);
    setBusy(true);
    setError('');
    const c = (asking.current = new AbortController());
    try {
      const p = await makeOwnText(text, c.signal);
      if (c.signal.aborted) return;
      ownTexts.set([p, ...ownTexts.get()]);
      draft.set('');
      go(`#/bai/${p.id}`);
    } catch (e) {
      if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'AI chưa trả lời được. Bạn thử lại nha.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={ai ? 'page narrow' : 'page alone'}>
      <h1>Dịch đoạn của bạn</h1>
      <p className="lead">Dán vài câu bạn thật sự muốn nói được: tin nhắn, email, chuyện kể. App tách từng câu, AI soạn câu mẫu.</p>
      {ai ? (
        <>
          <textarea className="paste" rows={7} maxLength={OWN_MAX_CHARS} aria-label="Đoạn tiếng Việt" placeholder="Hôm nay mình…" value={text} readOnly={busy} onChange={(e) => { draft.set(e.target.value); setError(''); }} />
          <p className="note" role="status">{busy ? <Thinking line={`AI đang soạn ${n} câu mẫu`} late="Đoạn dài thì lâu hơn, bạn chờ chút nha" /> : error || (n ? `${n} câu` : '')}</p>
          <button type="button" className="go" aria-disabled={busy} onClick={() => void make()}><Label busy={busy}>Soạn câu để dịch</Label></button>
        </>
      ) : (
        <><p className="tip">{off ? 'Phần này cần AI soạn câu mẫu, mà bạn đang chọn Không dùng AI. Bật lại trong Cài đặt là dùng được.' : 'Phần này cần AI soạn câu mẫu, mà app chưa có key nào. Key Gemini lấy miễn phí, dán một lần là xong.'}</p><a className="go" href="#/cai-dat">{off ? 'Mở Cài đặt' : 'Thêm key AI'}</a></>
      )}
    </main>
  );
}
