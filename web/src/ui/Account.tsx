import { signIn, signOut, syncNow, useAccount } from '../core/cloud/account';
import { toast } from './press';

/** At the end of the page list: "Đăng nhập", or the learner's first letter. */
export function AccountMark() {
  const a = useAccount();
  if (a.state === 'none') return null;
  if (a.state === 'out' || a.state === 'ended' || a.state === 'entering') {
    return <button type="button" className="who" aria-disabled={a.state === 'entering'} onClick={() => a.state !== 'entering' && void signIn()}>{a.state === 'ended' ? 'Đăng nhập lại' : 'Đăng nhập'}</button>;
  }
  const letter = [...(a.name || a.email || '?')][0].toUpperCase();
  return <a className="who" href="#/cai-dat" aria-label={`Tài khoản ${a.name || a.email}`} title={a.email}>{letter}</a>;
}

/** The same at the foot of the sidebar, in words. */
export function AccountRow() {
  const a = useAccount();
  if (a.state === 'none') return null;
  if (a.state === 'out' || a.state === 'ended' || a.state === 'entering') return <AccountMark />;
  return <a href="#/cai-dat" title={a.email}><span className="cut">{a.name || a.email}</span></a>;
}

const clock = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
export function AccountRows() {
  const a = useAccount();
  if (a.state === 'out' || a.state === 'ended' || a.state === 'entering') {
    const busy = a.state === 'entering';
    return (
      <>
        <p className="muted">{a.state === 'ended' ? 'Phiên đăng nhập đã hết hạn. Tiến độ vẫn còn trên máy này.' : 'Đăng nhập thì tiến độ đi theo bạn sang máy khác. Dùng chung tài khoản với Daily Listening.'}</p>
        <button type="button" className="key in" aria-disabled={busy} onClick={() => !busy && void signIn()}>{busy ? 'Đang mở Google…' : 'Đăng nhập bằng Google'}</button>
      </>
    );
  }
  const line = a.state === 'syncing' ? 'Đang lưu…' : a.state === 'waiting' ? 'Đang mất mạng. Có mạng lại thì app tự lưu.' : a.state === 'failed' ? a.why : a.at ? `Đã lưu vào tài khoản lúc ${clock(a.at)}.` : 'Chưa có tiến độ để lưu. Bạn chọn cấp hoặc dịch câu đầu tiên là app tự lưu.';
  const out = async () => {
    if (!window.confirm('Đăng xuất? Daily Listening mở cùng địa chỉ cũng đăng xuất theo. Tiến độ vẫn còn trên máy này.')) return;
    await signOut();
    toast('Đã đăng xuất.');
  };
  return (
    <>
      <p>{a.email || a.name}</p>
      <p className="muted" role="status">{line}</p>
      <div className="links">
        {(a.state === 'failed' || a.state === 'waiting') && <button type="button" onClick={() => void syncNow()}>Thử lại</button>}
        <button type="button" onClick={() => void out()}>Đăng xuất</button>
      </div>
    </>
  );
}
