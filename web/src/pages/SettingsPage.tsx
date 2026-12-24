import { useRef, useState } from 'react';
import { createProviderConfig, defaultsFor, keyLooksWrong, maskKey, NO_TEXT_PROVIDER, PROVIDER_KINDS, removeProvider, setDefaultProvider, testProvider, upsertProvider, useAiConfig, useAiStatus, type ProviderKind } from '../core/ai';
import { ownTexts } from '../core/ownText';
import { progress } from '../core/progress';
import { applyTheme, PER_DAY, settings, type Theme } from '../core/settings';
import { forget, isObject, PREFIX } from '../core/store';
import { LEVEL_IDS, LEVELS } from '../core/types';
import { Choice } from '../ui/bits';
import { toast } from '../ui/press';

const KEEP = ['settings', 'progress', 'own'] as const;

export default function SettingsPage() {
  const st = settings.use();
  const file = useRef<HTMLInputElement>(null);
  const set = (x: Partial<typeof st>) => settings.set({ ...st, ...x });
  const save = () => {
    const data = Object.fromEntries([['app', 'dich-cau'], ['settings', settings.get()], ['progress', progress.get()], ['own', ownTexts.get()]]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = 'daily-english.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const restore = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data: unknown = JSON.parse(await f.text());
      if (!isObject(data) || data.app !== 'dich-cau') throw new Error('not ours');
      if (!window.confirm('Lấy lại từ file sẽ thay hết tiến độ đang có trên máy này. Tiếp tục?')) return;
      for (const k of KEEP) if (data[k] !== undefined) localStorage.setItem(PREFIX + k, JSON.stringify(data[k]));
      localStorage.removeItem(`${PREFIX}session`);
      forget();
      applyTheme(settings.get().theme);
      toast('Đã lấy lại từ file.');
    } catch {
      toast('File này không phải của Daily English.');
    }
  };
  return (
    <main className="col page">
      <h1>Cài đặt</h1>
      <div className="field"><span>Cấp đang học</span><Choice label="Cấp đang học" value={st.level || 1} options={LEVEL_IDS.map((l) => [l, LEVELS[l]] as const)} onPick={(level) => set({ level })} /></div>
      <div className="field"><span>Câu mới mỗi ngày</span><Choice label="Câu mới mỗi ngày" value={st.perDay} options={PER_DAY.map((n) => [n, String(n)] as const)} onPick={(perDay) => set({ perDay })} /></div>
      <div className="field"><span>Màu nền</span><Choice<Theme> label="Màu nền" value={st.theme} options={[['system', 'Theo máy'], ['light', 'Sáng'], ['dark', 'Tối']]} onPick={(theme) => { set({ theme }); applyTheme(theme); }} /></div>
      <h2>AI chấm câu</h2>
      <Ai />
      <h2>Dữ liệu</h2>
      <p className="muted">Tiến độ nằm trên trình duyệt này. Đổi máy thì lưu ra file rồi mở lại bên kia.</p>
      <div className="links">
        <button type="button" onClick={save}>Lưu ra file</button>
        <button type="button" onClick={() => file.current?.click()}>Lấy lại từ file</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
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
      <p className="muted">Không có AI, app vẫn chấm được câu nằm trong các đáp án có sẵn và lỗi hay gặp. Có AI thì câu nào cũng chấm được. Key chỉ nằm trên máy này, dùng chung với Nghe Nối Âm nếu mở cùng địa chỉ.</p>
      {providers.length > 0 && (
        <ul className="rows">
          {providers.map((x) => (
            <li key={x.id}>
              <label><input type="radio" name="ai" checked={now === x.id} onChange={() => setDefaultProvider('text', x.id)} /> {x.label} <span className="muted">{x.model}{x.apiKey ? `, ${maskKey(x.apiKey)}` : ''}</span></label>
              <span className="links tight">
                <button type="button" onClick={() => void testProvider(x.id).then((r) => toast(r.message))}>Thử</button>
                <button type="button" onClick={() => window.confirm(`Xóa ${x.label}? Nghe Nối Âm trên cùng địa chỉ cũng mất key này.`) && removeProvider(x.id)}>Xóa</button>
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
    setNote('Đang thử key…');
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
      <button type="submit" className="go" aria-disabled={busy}>{busy ? 'Đang thử…' : 'Thêm key'}</button>
      {d.keyUrl && <div className="links"><a href={d.keyUrl} target="_blank" rel="noreferrer">Lấy key {d.label}</a></div>}
    </form>
  );
}
