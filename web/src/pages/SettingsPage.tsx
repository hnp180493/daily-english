import { useRef, useState } from 'react';
import { createProviderConfig, defaultsFor, keyLooksWrong, maskKey, NO_TEXT_PROVIDER, PROVIDER_KINDS, removeProvider, setDefaultProvider, testProvider, upsertProvider, useAiConfig, useAiStatus, type ProviderKind } from '../core/ai';
import { useAccount } from '../core/cloud/account';
import { applyDoc, cleanDoc, localDoc, mergeDocs } from '../core/merge';
import { applyTheme, change, PER_DAY, settings, type Theme } from '../core/settings';
import { isObject } from '../core/store';
import { LEVEL_IDS, LEVELS } from '../core/types';
import { AccountRows } from '../ui/Account';
import { Choice, Label } from '../ui/bits';
import { toast } from '../ui/press';

export default function SettingsPage() {
  const st = settings.use();
  const file = useRef<HTMLInputElement>(null);
  const account = useAccount().state;
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'dich-cau', ...localDoc() })], { type: 'application/json' }));
    a.download = 'daily-english.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const restore = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data: unknown = JSON.parse(await f.text());
      if (!isObject(data) || data.app !== 'dich-cau') throw new Error('not ours');
      applyDoc(mergeDocs(localDoc(), cleanDoc(data)));
      toast('Đã gộp tiến độ trong file vào máy này.');
    } catch {
      toast('File này không phải của Daily English.');
    }
  };
  return (
    <main className="page narrow">
      <h1>Cài đặt</h1>
      {account !== 'none' && <section className="set"><h2>Tài khoản</h2><div><AccountRows /></div></section>}
      <section className="set"><h2>Buổi học</h2><div>
      <div className="field"><span>Cấp đang học</span><Choice label="Cấp đang học" value={st.level || 1} options={LEVEL_IDS.map((l) => [l, LEVELS[l]] as const)} onPick={(level) => change({ level })} /></div>
      <div className="field"><span>Câu mới mỗi ngày</span><Choice label="Câu mới mỗi ngày" value={st.perDay} options={PER_DAY.map((n) => [n, String(n)] as const)} onPick={(perDay) => change({ perDay })} /></div>
      <div className="field"><span>Tự sửa trước khi xem đáp án</span><Choice label="Tự sửa trước khi xem đáp án" value={st.fix ? 1 : 0} options={[[1, 'Bật'], [0, 'Tắt']]} onPick={(v) => change({ fix: v === 1 })} /></div>
      <div className="field"><span>Màu nền</span><Choice<Theme> label="Màu nền" value={st.theme} options={[['system', 'Theo máy'], ['light', 'Sáng'], ['dark', 'Tối']]} onPick={(theme) => { change({ theme }); applyTheme(theme); }} /></div>
      </div></section>
      <section className="set"><h2>AI chấm câu</h2><div><Ai /></div></section>
      <section className="set"><h2>Dữ liệu</h2><div>
      <p className="muted">{account === 'none' || account === 'out' ? 'Tiến độ đang nằm trên trình duyệt này. Muốn giữ thêm một bản thì lưu ra file.' : 'Muốn giữ thêm một bản ngoài tài khoản thì lưu ra file.'}</p>
      <div className="links">
        <button type="button" onClick={save}>Lưu ra file</button>
        <button type="button" onClick={() => file.current?.click()}>Gộp từ file</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      </div></section>
    </main>
  );
}

function Ai() {
  const config = useAiConfig();
  const status = useAiStatus();
  const [adding, setAdding] = useState(false);
  const providers = config.providers;
  const now = config.defaultTextProvider === NO_TEXT_PROVIDER ? NO_TEXT_PROVIDER : (status.text?.id ?? NO_TEXT_PROVIDER);
  return (
    <>
      <p className="muted">Không có AI, app vẫn chấm được câu nằm trong các đáp án có sẵn và lỗi hay gặp. Có AI thì câu nào cũng chấm được. Key chỉ nằm trên máy này, dùng chung với Daily Listening nếu mở cùng địa chỉ.</p>
      {providers.length > 0 && (
        <ul className="rows">
          {providers.map((x) => (
            <li key={x.id}>
              <label><input type="radio" name="ai" checked={now === x.id} onChange={() => setDefaultProvider('text', x.id)} /> {x.label} <span className="muted">{x.model}{x.apiKey ? `, ${maskKey(x.apiKey)}` : ''}</span></label>
              <span className="links tight">
                <button type="button" onClick={() => void testProvider(x.id).then((r) => toast(r.message))}>Thử</button>
                <button type="button" onClick={() => window.confirm(`Xóa ${x.label}? Daily Listening trên cùng địa chỉ cũng mất key này.`) && removeProvider(x.id)}>Xóa</button>
              </span>
            </li>
          ))}
          <li><label><input type="radio" name="ai" checked={now === NO_TEXT_PROVIDER} onChange={() => setDefaultProvider('text', NO_TEXT_PROVIDER)} /> Không dùng AI</label></li>
        </ul>
      )}
      {adding || !providers.length ? <AddKey done={() => setAdding(false)} /> : <div className="links"><button type="button" onClick={() => setAdding(true)}>Thêm key khác</button></div>}
    </>
  );
}

function AddKey({ done }: { done: () => void }) {
  const [kind, setKind] = useState<ProviderKind>('gemini');
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [base, setBase] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const d = defaultsFor(kind);
  async function add() {
    if (busy) return;
    if (d.requiresKey && !key.trim()) return setNote('Bạn chưa dán key.');
    const p = { ...createProviderConfig(kind), apiKey: key.trim(), model: model.trim() || d.model, ...(d.requiresBaseUrl ? { baseUrl: base.trim() || d.baseUrl } : {}) };
    setBusy(true);
    setNote('Đang gọi thử một câu…');
    const r = await testProvider(p);
    setBusy(false);
    if (!r.ok) return setNote(r.message);
    upsertProvider(p);
    setDefaultProvider('text', p.id);
    toast('Xong, AI sẽ chấm câu cho bạn.');
    done();
  }
  return (
    <form className="add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <label>Nhà cung cấp<select value={kind} onChange={(e) => { setKind(e.target.value as ProviderKind); setNote(''); }}>{PROVIDER_KINDS.map((k) => <option key={k} value={k}>{defaultsFor(k).label}</option>)}</select></label>
      {d.requiresBaseUrl && <label>Địa chỉ máy chủ<input value={base} placeholder={d.baseUrl} onChange={(e) => setBase(e.target.value)} /></label>}
      <label>Key<input type="password" autoComplete="off" value={key} onChange={(e) => { setKey(e.target.value); setNote(''); }} /></label>
      <label>Model<input value={model} placeholder={d.model || 'tên model'} onChange={(e) => setModel(e.target.value)} /></label>
      <p className="note" role="status">{note || (key && keyLooksWrong(kind, key) ? d.keyHint : '')}</p>
      <button type="submit" className="go" aria-disabled={busy}><Label busy={busy}>Thêm key</Label></button>
      {d.keyUrl && <div className="links"><a href={d.keyUrl} target="_blank" rel="noreferrer">Lấy key {d.label}</a></div>}
    </form>
  );
}
