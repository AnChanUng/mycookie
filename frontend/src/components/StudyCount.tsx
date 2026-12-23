import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import api from '../api';
import { visitorId } from '../track';
import LoungeChat from './LoungeChat';
import { OPEN_DIRECT_EVENT } from './ProfilePopover';
import { account, onAccountChange } from '../sync';
import { membershipHeaders } from '../membership';
import { applyDirect, directLive, joinDirect, SETTLE_MS } from '../directSocket';

const PRESENCE_EVERY = 60 * 1000;

// 헤더 오른쪽 채팅 버튼. 접속 인원은 헤더에 표시하지 않는다.
export default function StudyCount() {
  const admin = useLocation().pathname.startsWith('/admin');
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  // 프로필 카드의 1:1 대화 버튼으로 연 상대({ nickname, at })
  const [directTarget, setDirectTarget] = useState(null);
  useEffect(() => {
    const onOpen = e => { if (!e.detail?.nickname) return; setDirectTarget({ nickname: e.detail.nickname, at: Date.now() }); setOpen(true); };
    window.addEventListener(OPEN_DIRECT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_DIRECT_EVENT, onOpen);
  }, []);
  const token = useSyncExternalStore(onAccountChange, () => account()?.token || '', () => '');
  const [privateNotice, setPrivateNotice] = useState({ token: '', count: 0 });
  const directUnread = privateNotice.token === token ? privateNotice.count : 0;
  useEffect(() => {
    if (!token || admin) return;
    let active = true, pending = false, again = false, stale = true, rows = [];
    const show = () => setPrivateNotice({ token, count: rows.reduce((n, t) => n + t.unread + (t.friendship === 'received' ? 1 : 0), 0) });
    const check = async () => {
      if (document.hidden) return;
      if (pending) { again = true; return; }
      pending = true;
      try {
        const { data } = await api.get('/direct', { headers: membershipHeaders(), timeout: 20000 });
        stale = false;
        rows = data;
        if (active) show();
      } catch { stale = true; /* Retry after a temporary connection failure. */ }
      finally { pending = false; if (again && active) { again = false; check(); } }
    };
    check();
    // 채팅 창을 연 동안에는 웹소켓이 바뀔 때마다 알려 준다. 보고 있는 대화는 곧 읽음이 되므로 잠깐 모았다가 표시한다
    const timer = setInterval(() => { if (!open || stale || !directLive()) check(); }, open ? 5000 : 15000);
    let soon, settle;
    const leave = open ? joinDirect(event => {
      if (event.type === 'down' || event.type === 'reactions') return;
      const next = applyDirect(rows, event);
      if (next) rows = next;
      clearTimeout(soon); clearTimeout(settle);
      if (!next || pending) check();
      else { soon = setTimeout(show, 400); settle = setTimeout(check, SETTLE_MS); }
    }) : undefined;
    document.addEventListener('visibilitychange', check);
    return () => { active = false; clearInterval(timer); clearTimeout(soon); clearTimeout(settle); leave?.(); document.removeEventListener('visibilitychange', check); };
  }, [token, admin, open]);

  // 화면을 보고 있는 동안만 1분마다 신호를 보낸다. 관리자 화면은 세지 않는다
  useEffect(() => {
    if (admin) return;
    const beat = () => {
      const id = visitorId();
      if (!id || document.hidden) return;
      api.post('/presence', { visitorId: id }, { timeout: 20000 })
        .then(res => setCount(res.data?.count || 0))
        .catch(() => {});
    };
    beat();
    const timer = setInterval(beat, PRESENCE_EVERY);
    document.addEventListener('visibilitychange', beat);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', beat); };
  }, [admin]);

  if (admin) return null;

  return (
    <>
      {/* 머리말에는 말풍선 아이콘만 둔다(진하게 칠한 버튼은 구독 하나만) */}
      <button type="button" className={`study-count${open ? ' on' : ''}`} onClick={() => setOpen(o => !o)}
        aria-expanded={open} aria-label="채팅" title="채팅 열기">
        <svg className="study-count-icon" viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
          <path d="M4 12a8 7 0 1 1 3.4 5.7L4 19l1.1-3.3A6.6 6.6 0 0 1 4 12z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
        {(unread || directUnread > 0) && !open && <span className="study-count-new" aria-label="새 채팅 또는 친구 요청" />}
      </button>
      {/* 헤더의 흐림 효과 안에서는 고정 위치가 헤더 기준이 되므로 body에 붙인다 */}
      {createPortal(
        <LoungeChat open={open} online={count} onClose={() => setOpen(false)} onOnline={setCount} onUnread={setUnread} directUnread={directUnread} directTarget={directTarget} />,
        document.body,
      )}
    </>
  );
}
