import { useEffect, useId, useRef } from 'react';
import FriendUpdate from './FriendUpdate';
import './FriendUpdateDialog.css';

export default function FriendUpdateDialog({ token, turns, onClose }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} className="friend-update-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <header className="friend-update-header">
        <h2 id={titleId}>친구에게 근황 전하기</h2>
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" onClick={onClose}>닫기</button>
      </header>
      <FriendUpdate token={token} turns={turns} />
    </dialog>
  );
}
