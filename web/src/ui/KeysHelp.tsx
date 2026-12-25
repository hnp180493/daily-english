import { useRef } from 'react';
import { Icon } from './Icon';
import { KEY_ROWS } from './keys';

/** The little keyboard at the top of the translation screen, and the list it opens ("?" opens it too, Esc closes). */
export function KeysHelp() {
  const box = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="keys-open" data-key="keys" aria-label="Phím tắt" title="Phím tắt" onClick={() => box.current?.showModal()}><Icon name="keys" size={22} /></button>
      <dialog ref={box} className="keys-help" aria-labelledby="keys-title" onClick={(e) => e.target === box.current && box.current.close()}>
        <header><h2 id="keys-title">Phím tắt</h2><button type="button" className="keys-open" aria-label="Đóng" onClick={() => box.current?.close()}><Icon name="close" size={22} /></button></header>
        <dl>{KEY_ROWS.map(([keys, what]) => <div key={what} style={{ display: 'contents' }}><dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt><dd>{what}</dd></div>)}</dl>
        <p className="muted">Phím có Ctrl bấm được cả lúc đang gõ.</p>
      </dialog>
    </>
  );
}
