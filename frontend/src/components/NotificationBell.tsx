import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { account, onAccountChange } from '../sync';
import { OPEN_DIRECT_EVENT } from './ProfilePopover';
import LineIcon from './LineIcon';
import { acceptFriend, ago, connectNotifications, dayGroup, deleteNotification, isWatching, loadNotifications, loadNotificationSettings,
  readNotification, readNotificationsUpTo, saveNotificationSettings } from '../notifications';
import type { NotificationFilter } from '../notifications';
import type { NotificationItem, NotificationKind, NotificationSettings } from '../types/notification';
import './NotificationBell.css';

const LOOK: Record<NotificationKind, { icon: string; tone: string }> = {
  MESSAGE: { icon: 'message', tone: 'var(--tone-web)' },
  FRIEND_REQUEST: { icon: 'user', tone: 'var(--tone-exam)' },
  FRIEND_ACCEPTED: { icon: 'user', tone: 'var(--tone-exam)' },
  TIER_UP: { icon: 'medal', tone: 'var(--tone-aptitude)' },
  QUEST: { icon: 'bolt', tone: 'var(--tone-cert)' },
  GOAL_READY: { icon: 'gift', tone: 'var(--tone-ai)' },
};
const FILTERS: { key: NotificationFilter; label: string }[] = [
  { key: 'all', label: '전체' }, { key: 'social', label: '친구와 대화' }, { key: 'reward', label: '등급과 포인트' },
];
const SETTINGS: { key: keyof NotificationSettings; label: string; desc: string }[] = [
  { key: 'social', label: '친구와 대화', desc: '새 메시지, 친구 요청과 수락' },
  { key: 'reward', label: '등급과 포인트', desc: '승급, 오늘의 퀘스트, 목표 아이템' },
  { key: 'popup', label: '화면에 바로 띄우기', desc: '사이트를 보는 동안 새 알림을 잠깐 보여 줘요' },
];
const TOAST_MS = 6000;
const token = () => account()?.token || '';
// 좁은 화면에서는 아래에서 올라오는 창으로 보여 준다. 머리말의 흐림 효과가 fixed 위치를 가두므로 body에 붙인다
const NARROW = '(max-width: 640px)';
const isNarrow = () => typeof window !== 'undefined' && !!window.matchMedia?.(NARROW).matches;
const onNarrowChange = (done: () => void) => {
  const query = window.matchMedia?.(NARROW);
  query?.addEventListener?.('change', done);
  return () => query?.removeEventListener?.('change', done);
};

function KindIcon({ kind }: { kind: NotificationKind }) {
  const look = LOOK[kind];
  return <span className="nt-icon" style={{ '--tone': look.tone } as CSSProperties}><LineIcon name={look.icon} size={18} /></span>;
}

// 머리말의 종 모양 버튼. 로그인한 계정에게만 보이고, 누르면 알림 목록과 설정이 열린다
export default function NotificationBell() {
  const signedIn = useSyncExternalStore(onAccountChange, token, () => '');
  return signedIn ? <Bell key={signedIn} /> : null;
}

function Bell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const narrow = useSyncExternalStore(onNarrowChange, isNarrow, () => false);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'list' | 'settings'>('list');
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<NotificationItem | null>(null);
  const [arrived, setArrived] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  useEffect(() => { opened.current = open; }, [open]);

  useEffect(() => connectNotifications(update => {
    setUnread(update.unread);
    if (!update.item) return;
    setArrived(n => n + 1);
    // 승급은 축하 카드가 따로 뜬다. 목록이나 그 대화를 보고 있으면 띄우지 않는다
    if (update.popup && !opened.current && update.item.kind !== 'TIER_UP' && !isWatching(update.item.threadId)) setToast(update.item);
  }), []);

  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setOpen(false); }
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent) => { const at = e.target as Node; if (!box.current?.contains(at) && !panel.current?.contains(at)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const follow = useCallback((item: NotificationItem) => {
    setOpen(false); setToast(null);
    if (!item.read) readNotification(item.id).then(setUnread).catch(() => {});
    if (item.category === 'SOCIAL') { if (item.nickname) window.dispatchEvent(new CustomEvent(OPEN_DIRECT_EVENT, { detail: { nickname: item.nickname } })); }
    else if (item.link) navigate(item.link);
  }, [navigate]);
  const closeToast = useCallback(() => setToast(null), []);

  const sheet = <section id="nt-panel" ref={panel} className="nt-panel" aria-label="알림">
    {view === 'list'
      ? <List unread={unread} arrived={arrived} onUnread={setUnread} onFollow={follow} onSettings={() => setView('settings')} />
      : <Settings onBack={() => setView('list')} />}
  </section>;

  return <div className="nt" ref={box}>
    <button type="button" ref={button} className={`nt-trigger${open ? ' on' : ''}`} aria-expanded={open} aria-controls="nt-panel"
      aria-label={unread ? `알림, 읽지 않은 알림 ${unread}개` : '알림'} title="알림"
      onClick={() => { setOpen(o => !o); setView('list'); setToast(null); }}>
      <LineIcon name="bell" size={19} />
      {unread > 0 && <span className="nt-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && (narrow ? createPortal(sheet, document.body) : sheet)}
    {toast && typeof document !== 'undefined' && document.body && createPortal(<Toast key={toast.id} item={toast} onFollow={follow} onClose={closeToast} />, document.body)}
  </div>;
}

function List({ unread, arrived, onUnread, onFollow, onSettings }: {
  unread: number; arrived: number; onUnread: (n: number) => void; onFollow: (item: NotificationItem) => void; onSettings: () => void;
}) {
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);

  // 열 때, 분류를 바꿀 때, 열어 둔 동안 새 알림이 올 때 처음부터 다시 받는다
  useEffect(() => {
    let alive = true;
    loadNotifications(filter)
      .then(page => { if (alive) { setItems(page.items); setNext(page.next); onUnread(page.unread); setState('ready'); } })
      .catch(() => { if (alive) setState('error'); });
    return () => { alive = false; };
  }, [filter, arrived, retry, onUnread]);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setNotice('');
    try { await action(); }
    catch { setNotice('처리하지 못했어요. 잠시 후 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  };
  const more = () => run(async () => {
    const page = await loadNotifications(filter, next);
    setItems(prev => [...prev, ...page.items.filter(item => !prev.some(p => p.id === item.id))]);
    setNext(page.next);
  });
  // 분류를 골라 본 상태에서는 다른 분류까지 읽음으로 바뀌므로 전체에서만 보여 준다
  const readAll = () => run(async () => {
    onUnread(await readNotificationsUpTo(items[0].id));
    setItems(prev => prev.map(item => ({ ...item, read: true })));
  });
  const remove = (item: NotificationItem) => run(async () => {
    onUnread(await deleteNotification(item.id));
    setItems(prev => prev.filter(p => p.id !== item.id));
  });
  const accept = (item: NotificationItem) => run(async () => {
    if (item.threadId === null) return;
    await acceptFriend(item.threadId);
    setItems(prev => prev.map(p => (p.id === item.id ? { ...p, read: true } : p)));
    setNotice(`${item.nickname}님과 친구가 됐어요.`);
  });
  const groups = (['오늘', '어제', '이전'] as const).map(name => ({ name, rows: items.filter(item => dayGroup(item.at) === name) })).filter(g => g.rows.length);

  return <>
    <header className="nt-head">
      <h2>알림</h2>
      {filter === 'all' && unread > 0 && items.length > 0 && <button type="button" className="nt-text" disabled={busy} onClick={readAll}>모두 읽음</button>}
      <button type="button" className="nt-round" onClick={onSettings} aria-label="알림 설정" title="알림 설정"><LineIcon name="gear" size={18} /></button>
    </header>
    <div className="nt-filters" role="group" aria-label="알림 분류">
      {FILTERS.map(f => <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => { if (f.key !== filter) { setState('loading'); setItems([]); setFilter(f.key); } }}>{f.label}</button>)}
    </div>
    {notice && <p className="nt-notice" role="status">{notice}</p>}
    <div className="nt-scroll" aria-busy={state === 'loading'}>
      {state === 'loading' && <ul className="nt-skeleton" aria-label="알림을 불러오는 중">{[0, 1, 2].map(i => <li key={i}><i /><span><b /><em /></span></li>)}</ul>}
      {state === 'error' && <div className="nt-empty"><b>알림을 불러오지 못했어요</b>
        <button type="button" className="nt-more" onClick={() => { setState('loading'); setRetry(n => n + 1); }}>다시 시도</button></div>}
      {state === 'ready' && !items.length && <div className="nt-empty"><span><LineIcon name="bell" size={26} /></span><b>아직 알림이 없어요</b>
        <p>친구 요청, 새 메시지, 승급 소식이 오면 여기에 모아 드려요.</p></div>}
      {state === 'ready' && groups.map(group => <section key={group.name} className="nt-group">
        <h3>{group.name}</h3>
        <ul>{group.rows.map(item => <li key={item.id} className={`nt-item${item.read ? '' : ' unread'}`}>
          <button type="button" className="nt-main" onClick={() => onFollow(item)}>
            <KindIcon kind={item.kind} />
            <span className="nt-copy"><b>{item.title}{!item.read && <span className="sr-only"> (읽지 않음)</span>}</b><span>{item.body}</span><time dateTime={item.at}>{ago(item.at)}</time></span>
          </button>
          {item.kind === 'FRIEND_REQUEST' && !item.read && <button type="button" className="nt-accept" disabled={busy} onClick={() => accept(item)}>수락</button>}
          <button type="button" className="nt-remove" disabled={busy} onClick={() => remove(item)} aria-label={`${item.title} 알림 지우기`} title="지우기">
            <LineIcon name="close" size={14} /></button>
        </li>)}</ul>
      </section>)}
      {state === 'ready' && next !== null && <button type="button" className="nt-more" disabled={busy} onClick={more}>이전 알림 더 보기</button>}
    </div>
  </>;
}

function Settings({ onBack }: { onBack: () => void }) {
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    loadNotificationSettings().then(data => { if (alive) setSettings(data); }).catch(() => { if (alive) setError('설정을 불러오지 못했어요.'); });
    return () => { alive = false; };
  }, []);
  const toggle = async (key: keyof NotificationSettings) => {
    if (!settings || busy) return;
    const before = settings, next = { ...settings, [key]: !settings[key] };
    setSettings(next); setBusy(true); setError('');
    try { setSettings(await saveNotificationSettings(next)); }
    catch { setSettings(before); setError('저장하지 못했어요. 잠시 후 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  };
  return <>
    <header className="nt-head">
      <button type="button" className="nt-round nt-back" onClick={onBack} aria-label="알림 목록으로"><LineIcon name="chevron" size={18} /></button>
      <h2>알림 설정</h2>
    </header>
    {error && <p className="nt-notice" role="alert">{error}</p>}
    <ul className="nt-settings">
      {settings && SETTINGS.map(s => <li key={s.key}>
        <span id={`nt-set-${s.key}`}><b>{s.label}</b><small>{s.desc}</small></span>
        <button type="button" role="switch" aria-checked={settings[s.key]} aria-labelledby={`nt-set-${s.key}`} className="nt-switch" onClick={() => toggle(s.key)}><i /></button>
      </li>)}
    </ul>
    <p className="nt-foot">끈 분류의 알림은 저장하지 않아요. 알림은 90일 뒤에 지워져요.</p>
  </>;
}

// 새 알림을 잠깐 띄운다. 초점을 빼앗지 않고, 마우스를 올리거나 초점이 들어와 있으면 닫지 않는다
function Toast({ item, onFollow, onClose }: { item: NotificationItem; onFollow: (item: NotificationItem) => void; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return undefined;
    const timer = setTimeout(onClose, TOAST_MS);
    return () => clearTimeout(timer);
  }, [paused, onClose]);
  return <aside className="nt-toast" role="status" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
    onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
    <button type="button" className="nt-main" onClick={() => onFollow(item)}>
      <KindIcon kind={item.kind} />
      <span className="nt-copy"><b>{item.title}</b><span>{item.body}</span></span>
    </button>
    <button type="button" className="nt-round" onClick={onClose} aria-label="새 알림 닫기"><LineIcon name="close" size={16} /></button>
  </aside>;
}
