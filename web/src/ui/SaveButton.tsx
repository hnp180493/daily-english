import { isSaved, saved, savedIds, toggleSaved } from '../core/saved';
import { Icon } from './Icon';
import { toast } from './press';

/** Keeps a sentence or a passage for "Đã lưu" in Kho bài, or takes it out. `words`: among the links of a page, said in words. */
export function SaveButton({ id, words, hot }: { id: string; words?: boolean; hot?: boolean }) {
  const all = saved.use();
  const on = isSaved(all, id);
  const what = id.startsWith('p:') ? 'bài' : 'câu';
  const press = () => {
    // the first one ever: where it went
    if (!on && !savedIds(all).length) toast('Đã lưu. Xem lại trong Kho bài, mục “Đã lưu”.');
    toggleSaved(id);
  };
  if (words) return <button type="button" className={on ? 'kept' : undefined} onClick={press}><Icon name="save" size={18} />{on ? 'Đã lưu' : `Lưu ${what}`}</button>;
  // a click leaves the focus where it was: Enter still goes on to the next sentence
  return <button type="button" className="save" onMouseDown={(e) => e.preventDefault()} aria-pressed={on} aria-label={`Lưu ${what} này`} title={`${on ? 'Bỏ lưu' : `Lưu ${what} này`}${hot ? ' (S)' : ''}`} data-key={hot ? 'save' : undefined} onClick={press}><Icon name="save" size={22} /></button>;
}
