import { Component, useEffect, type ReactNode } from 'react';
import HomePage from './pages/HomePage';
import LibraryPage, { FramePage, PassagePage } from './pages/LibraryPage';
import OwnTextPage from './pages/OwnTextPage';
import ProgressPage from './pages/ProgressPage';
import ReviewPage from './pages/ReviewPage';
import SessionPage from './pages/SessionPage';
import SettingsPage from './pages/SettingsPage';
import { AccountMark } from './ui/Account';
import { Toasts } from './ui/bits';
import { useRoute } from './ui/nav';

const NAV = [['', 'Hôm nay'], ['bai', 'Kho bài'], ['on-tap', 'Ôn tập'], ['tien-do', 'Tiến độ'], ['cai-dat', 'Cài đặt']] as const;

function Page({ route: [name, id] }: { route: string[] }) {
  if (name === 'bai') return id ? <PassagePage id={id} /> : <LibraryPage tab="bai" />;
  if (name === 'mau') return id ? <FramePage id={id} /> : <LibraryPage tab="mau" />;
  if (name === 'cua-ban') return <OwnTextPage />;
  if (name === 'on-tap') return <ReviewPage />;
  if (name === 'tien-do') return <ProgressPage />;
  if (name === 'cai-dat') return <SettingsPage />;
  return <HomePage />;
}

export default function App() {
  const route = useRoute();
  const path = route.join('/');
  const here = route[0] === 'mau' || route[0] === 'cua-ban' ? 'bai' : (route[0] ?? '');
  // (scrollTo returns a promise in new browsers, which an effect must not return)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  return (
    <>
      <div id="app">
        {route[0] === 'dich' ? <SessionPage /> : (
          <>
            <nav className="col nav" aria-label="Trang">
              <strong>Daily English</strong>
              {NAV.map(([to, label]) => <a key={to} className={to === 'cai-dat' ? 'set' : undefined} href={`#/${to}`} aria-current={here === to ? 'page' : undefined}>{label}</a>)}
              <AccountMark />
            </nav>
            <Page key={path} route={route} />
          </>
        )}
      </div>
      <Toasts />
    </>
  );
}

/** A crash shows this instead of a white page; what was learned stays in the browser. */
export class Rescue extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return <main className="col home"><h1>App bị lỗi giữa chừng</h1><p className="muted">Tiến độ của bạn vẫn còn trên máy.</p><button type="button" className="go" onClick={() => { window.location.hash = '#/'; window.location.reload(); }}>Mở lại</button></main>;
  }
}
