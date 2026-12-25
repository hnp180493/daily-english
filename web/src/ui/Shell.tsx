// The menu: a sidebar on a wide window, a bar on top and tabs at the foot on a phone, as in Nghe Nối Âm.
import { useEffect, type ReactNode } from 'react';
import { cardsToItems, settleOpen } from '../core/plan';
import { dueIds, progress } from '../core/progress';
import { AccountMark, AccountRow } from './Account';
import { Icon, Mark, type IconName } from './Icon';
import { useDay } from './useDay';

const PAGES: readonly (readonly [to: string, label: string, icon: IconName])[] = [['', 'Hôm nay', 'today'], ['bai', 'Kho bài', 'library'], ['on-tap', 'Ôn tập', 'review'], ['tien-do', 'Tiến độ', 'progress']];
/** Daily Listening (its old name, still in many comments here: Nghe Nối Âm), served by another repository under this site's address. The whole address, so it also works from localhost. */
const LISTENING_URL = 'https://dailyenglish.qzz.io/english-listening/';
/** Its lesson pages anyone can read (also what search engines find them by). */
const LISTENING_LESSONS_URL = `${LISTENING_URL}bai-hoc/`;
/** As at the foot of the old site. */
const YEAR = new Date().getFullYear();
const EMAIL = 'phuochnsw@gmail.com';
const FANPAGE = 'https://www.facebook.com/profile.php?id=100063987783234';

export function Shell({ here, children }: { here: string; children: ReactNode }) {
  const p = progress.use();
  // back from translating: what was graded last is written down before any page counts
  useEffect(settleOpen, []);
  const due = cardsToItems(dueIds(p, useDay()), p).length;
  const count = (to: string) => (to === 'on-tap' && due > 0 ? <><b className="due" aria-hidden="true">{due > 99 ? '99+' : due}</b><span className="sr">, {due} câu tới lúc ôn</span></> : null);
  const cur = (to: string) => (here === to ? 'page' as const : undefined);
  return (
    <div className="shell">
      <aside className="side">
        <a className="brand" href="#/"><Mark />Daily English</a>
        <nav aria-label="Trang">
          {PAGES.map(([to, label, icon]) => <a key={to} href={`#/${to}`} aria-current={cur(to)}><span><Icon name={icon} />{label}</span>{count(to)}</a>)}
        </nav>
        <a className="sister" href={LISTENING_URL}><Icon name="listen" /><span>Daily Listening<small>Luyện nghe tiếng Anh</small></span><Icon name="out" size={16} /></a>
        <div className="foot"><a href="#/cai-dat" aria-current={cur('cai-dat')}>Cài đặt</a><AccountRow /></div>
      </aside>
      <header className="bar-top">
        <a className="brand" href="#/"><Mark size={28} />Daily English</a>
        <AccountMark />
        <a className="tool" href="#/cai-dat" aria-label="Cài đặt" aria-current={cur('cai-dat')}><Icon name="settings" size={22} /></a>
      </header>
      <div className="stage">
        {children}
        <footer className="end">
          <span>Góp ý hay báo lỗi</span>
          <a href={`mailto:${EMAIL}`}><Icon name="mail" size={18} />{EMAIL}</a>
          <a href={FANPAGE} target="_blank" rel="noopener noreferrer"><Icon name="facebook" size={18} />Facebook</a>
          <a href="./mau-cau/"><Icon name="library" size={18} />Các mẫu câu</a>
          <a href={LISTENING_LESSONS_URL}><Icon name="listen" size={18} />Bài học luyện nghe</a>
          <small>© {YEAR} Daily English</small>
        </footer>
      </div>
      <nav className="tabs" aria-label="Trang">
        {PAGES.map(([to, label, icon]) => <a key={to} href={`#/${to}`} aria-current={cur(to)}><span className="tab-i"><Icon name={icon} size={22} />{count(to)}</span>{label}</a>)}
        <a href={LISTENING_URL} aria-label="Daily Listening, luyện nghe tiếng Anh"><span className="tab-i"><Icon name="listen" size={22} /></span>Listening</a>
      </nav>
    </div>
  );
}
