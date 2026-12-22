import { useEffect, useId, useRef } from 'react';
import FriendUpdate from './FriendUpdate';
import './FriendUpdateDialog.css';

export default function FriendUpdateDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // 부모가 대화상자를 지우기 전에 먼저 닫아야 브라우저가 연 버튼으로 초점을 돌려준다
  function dismiss() {
    ref.current?.close();
    onClose();
  }

  return (
    <dialog ref={ref} className="friend-update-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); dismiss(); }}>
      <header className="friend-update-header">
        <h2 id={titleId}>친구에게 근황 전하기</h2>
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" onClick={dismiss}>닫기</button>
      </header>
      <FriendUpdate />
    </dialog>
  );
}
