import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { account, onAccountChange } from '../sync';
import { membershipHeaders } from '../membership';
import { PROFILE_FRAMES, PROFILE_THEMES, SHOP_AVATARS, SHOP_AVATAR_NAMES, SHOP_AVATAR_RARITY, describeItem, rarityClass } from '../data/profileOptions';
import ShopGoal from '../components/ShopGoal';
import ShopTryOn from '../components/ShopTryOn';
import '../styles/profile-frames.css';
import './PointShopPage.css';

// 포인트 상점. 출석, 문제 풀이, 승급으로 모은 포인트로 프로필 꾸미기 아이템을 산다.
// 지급 기준은 서버 PointService와 같은 값이다. 새 풀이는 하루 100문제까지 인정하고, 넘는 몫(예전 기록 포함)은 다음 날 이어서 들어온다
const KINDS = [
  { kind: 'avatar', title: '대표 아이콘', note: '프로필, 채팅, 순위에 보이는 아이콘' },
  { kind: 'theme', title: '카드 테마', note: '프로필 카드의 강조 색' },
  { kind: 'frame', title: '아이콘 테두리', note: '아이콘을 감싸는 움직이는 고리' },
];
// 로그인 전 미리 보기. 가격과 재고는 서버가 정하므로 종류별 생김새만 쿠키로 보여 준다
const PREVIEW_COUNT = 5;
const PREVIEW = {
  avatar: ['🍪', ...SHOP_AVATARS.filter(a => !SHOP_AVATAR_RARITY[a]).slice(0, PREVIEW_COUNT - 1)].map(value => ({ value, label: value === '🍪' ? '기본 쿠키' : SHOP_AVATAR_NAMES[value] })),
  theme: PROFILE_THEMES.filter(t => t.shop).slice(0, PREVIEW_COUNT).map(t => ({ value: t.key, label: `${t.label} 테마`, color: t.color })),
  frame: PROFILE_FRAMES.filter(f => f.shop).slice(0, PREVIEW_COUNT).map(f => ({ value: f.key, label: f.label })),
};
const snapshot = () => account()?.token || '';

// 상점 칸을 한 줄로 늘어놓고 좌우 버튼(또는 옆으로 밀기)으로 넘긴다. 줄이 길어져 화면이 아래로 늘어나지 않게 한다
function Shelf({ label, children }: { label?; children? }) {
  const track = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, children]);
  const move = dir => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.9, behavior: 'smooth' });
  return <div className={`ps-shelf${edge.start ? '' : ' can-prev'}${edge.end ? '' : ' can-next'}`}>
    <ul ref={track} className="ps-grid" onScroll={measure} onPointerMove={tilt} onPointerOut={untilt} aria-label={label}>{children}</ul>
    {!edge.start && <button type="button" className="ps-shelf-btn prev" onClick={() => move(-1)} aria-label={`${label} 이전 칸`}>‹</button>}
    {!edge.end && <button type="button" className="ps-shelf-btn next" onClick={() => move(1)} aria-label={`${label} 다음 칸`}>›</button>}
  </div>;
}

// 마우스를 올린 상점 칸을 커서 쪽으로 살짝 기울이고 빛을 비춘다. 터치 · 펜은 기울이지 않는다(CSS가 움직임 줄이기 설정도 끈다)
const MAX_TILT = 7;
function tilt(event) {
  if (event.pointerType !== 'mouse') return;
  const card = event.target.closest?.('.ps-item');
  if (!card) return;
  const box = card.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
  card.style.setProperty('--rx', `${((0.5 - y) * MAX_TILT * 2).toFixed(2)}deg`);
  card.style.setProperty('--ry', `${((x - 0.5) * MAX_TILT * 2).toFixed(2)}deg`);
  card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
  card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
}
function untilt(event) {
  const card = event.target.closest?.('.ps-item');
  if (card && !card.contains(event.relatedTarget)) for (const p of ['--rx', '--ry', '--mx', '--my']) card.style.removeProperty(p);
}


export default function PointShopPage() {
  const token = useSyncExternalStore(onAccountChange, snapshot, () => '');
  const [data, setData] = useState({ loading: true, error: '', summary: null });
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState(null);
  // 입어 본 품목(종류마다 하나). 팝업을 닫아도 남아 있어 다른 종류를 골라 함께 입어 볼 수 있다
  const [tried, setTried] = useState<Record<string, string>>({});
  const [trying, setTrying] = useState(false);
  const tryOn = key => { setMessage(null); setTried(t => ({ ...t, [describeItem(key).kind]: key })); setTrying(true); };
  const takeOff = kind => setTried(t => Object.fromEntries(Object.entries(t).filter(([k]) => k !== kind)));

  useEffect(() => {
    if (!token) { setData({ loading: false, error: '', summary: null }); return undefined; }
    const controller = new AbortController();
    setData(d => ({ ...d, loading: true, error: '' }));
    // 출석은 접속하면 자동으로 받는다(AutoAttend). 여기서도 먼저 불러 두면 잔액과 출석 표시가 바로 맞는다. 하루 한 번만 들어간다
    api.post('/points/attend', null, { headers: membershipHeaders(), signal: controller.signal, timeout: 30000 }).catch(() => null)
      .then(() => api.get('/points', { headers: membershipHeaders(), signal: controller.signal, timeout: 30000 }))
      .then(({ data: summary }) => setData({ loading: false, error: '', summary }))
      .catch(() => { if (!controller.signal.aborted) setData({ loading: false, error: '포인트를 불러오지 못했어요. 새로고침해 주세요.', summary: null }); });
    return () => controller.abort();
  }, [token]);

  const buy = async (item) => {
    const { label } = describeItem(item.key);
    if (!window.confirm(`${label}을(를) ${item.price.toLocaleString()}P에 살까요?`)) return;
    setBusy(item.key); setMessage(null);
    try {
      const { data: summary } = await api.post('/points/shop', { item: item.key }, { headers: membershipHeaders(), timeout: 15000 });
      setData({ loading: false, error: '', summary });
      setMessage({ ok: true, text: `${label}을(를) 샀어요. 입어보기에서 바로 적용할 수 있어요.` });
    } catch (error) {
      setMessage({ ok: false, text: error?.response?.data?.error || '사지 못했어요. 잠시 후 다시 시도해 주세요.' });
    } finally { setBusy(''); }
  };

  // 목표는 하나만 둔다. 이미 목표인 아이템을 다시 누르면 비운다
  const setGoal = async key => {
    setBusy(`goal:${key}`); setMessage(null);
    try {
      const { data: summary } = await api.put('/points/goal', { item: key }, { headers: membershipHeaders(), timeout: 15000 });
      setData({ loading: false, error: '', summary });
    } catch (error) {
      setMessage({ ok: false, text: error?.response?.data?.error || '목표를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.' });
    } finally { setBusy(''); }
  };

  const s = data.summary;
  const goalItem = s?.goal && s.shop.find(i => i.key === s.goal.key);
  const goalButton = (key, label) => {
    const on = s.goal?.key === key;
    return <button type="button" className={`ps-goal-btn${on ? ' on' : ''}`} aria-pressed={on} aria-label={`${label} 목표로 정하기`} title={on ? '목표 그만두기' : '목표로 정하기'} disabled={!!busy} onClick={() => setGoal(on ? null : key)}>{on ? '♥' : '♡'}</button>;
  };
  const owned = s?.owned || [];
  // 서버가 준 순서와 상관없이 늘 싼 것부터 늘어놓는다(값이 같으면 서버 순서)
  const shop = [...(s?.shop || [])].sort((a, b) => a.price - b.price);
  // 신화는 줄 진열대 대신 맨 위에 크게 보여 준다
  const mythic = shop.filter(i => describeItem(i.key).rarity === '신화');

  return <div className="ps fade-in">
    <header className="page-header">
      <h1>포인트 상점</h1>
    </header>

    {!token ? <div className="ps-card ps-empty">
      <p>포인트는 로그인한 계정에 쌓여요. 지금까지 푼 문제와 승급한 몫도 로그인하면 하루 100문제씩 이어서 받아요.</p>
      <Link to="/account#settings" className="ds-btn ds-btn--primary ds-btn--sm">로그인하기</Link>
    </div> : <>
      <section className="ps-hero" aria-label="내 포인트">
        <span className="ps-coin" aria-hidden="true"><i>P</i></span>
        <div className="ps-balance">
          <span>내 포인트</span>
          <strong>{s ? s.balance.toLocaleString() : data.loading ? '…' : '–'}<small>P</small></strong>
        </div>
        <Link to="/points" className="ps-history-link">포인트 내역 <span aria-hidden="true">›</span></Link>
        <div className="ps-attend">
          <span>{s?.streak ? `${s.streak}일 연속 출석 중` : '출석은 접속하면 자동이에요'}</span>
          <b className={s?.attendedToday ? 'on' : ''}>{!s ? '…' : s.attendedToday ? '✓ 오늘 출석 완료' : '오늘 출석을 확인하는 중'}</b>
        </div>
      </section>
      {s?.pendingSolved > 0 && <p className="ps-message" role="status">하루에 {s.dailySolvedCap.toLocaleString()}문제까지 포인트로 쌓여요. 남은 {s.pendingSolved.toLocaleString()}문제 몫은 내일부터 이어서 들어와요.</p>}
      {goalItem && <ShopGoal goal={s.goal} balance={s.balance} busy={!!busy} onBuy={() => buy(goalItem)} onClear={() => setGoal(null)} />}
      {data.error && <p className="ps-message bad" role="alert">{data.error}</p>}
      {message && <p className={`ps-message${message.ok ? '' : ' bad'}`} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
    </>}

    {!token && KINDS.map(({ kind, title, note }) => <section key={kind} className="ps-section ps-peek">
      <div className="ps-section-head"><h2>{title}</h2><span>{note}</span></div>
      <ul className="ps-peek-grid">
        {PREVIEW[kind].map(item => <li key={item.value} className="ps-item">
          <div className="ps-preview" aria-hidden="true">
            {kind === 'avatar' && <span className="ps-emoji">{item.value}</span>}
            {kind === 'theme' && <span className="ps-peek-theme" style={{ '--swatch': item.color }}>🍪</span>}
            {kind === 'frame' && <span className={`pf-avatar frame-${item.value}`} style={{ '--pf-size': '44px' }}>🍪</span>}
          </div>
          <b>{item.label}</b>
          <span className="ps-peek-lock">로그인하면 살 수 있어요</span>
        </li>)}
      </ul>
    </section>)}

    {/* 상점에는 포인트와 아이템만 둔다. 오늘의 퀘스트와 포인트 받는 법은 /quests 화면에서 본다 */}
    {mythic.length > 0 && <section className="ps-section ps-mythic" aria-label="신화 아이템">
      <div className="ps-section-head"><h2>신화</h2><span>상점에서 가장 귀한 아이템</span></div>
      <ul>
        {mythic.map(item => {
          const d = describeItem(item.key);
          const has = owned.includes(item.key);
          const left = item.price - s.balance;
          return <li key={item.key} className={`ps-myth${has ? ' owned' : ''}`}>
            {!has && goalButton(item.key, d.label)}
            <div className="ps-myth-stage" style={d.kind === 'theme' ? { background: d.gradient } : undefined} aria-hidden="true">
              {d.kind === 'avatar' && <span className="pf-avatar avatar-mythic" style={{ '--pf-size': '72px' }}>{d.value}</span>}
              {d.kind === 'frame' && <span className={`pf-avatar frame-${d.value}`} style={{ '--pf-size': '68px' }}>🍪</span>}
            </div>
            <div className="ps-myth-info">
              <small>{KINDS.find(k => k.kind === d.kind).title}</small>
              <b>{d.label}</b>
              <span className="ps-myth-price">{item.price.toLocaleString()}P</span>
              {!has && left > 0 && <span className="ps-myth-bar" role="progressbar" aria-label={`${d.label}까지 모은 포인트`} aria-valuemin={0} aria-valuemax={item.price} aria-valuenow={s.balance}><i style={{ width: `${Math.max(2, s.balance / item.price * 100)}%` }} /></span>}
              <div className="ps-myth-actions">
              <button type="button" className="ps-myth-try" aria-label={`${d.label} 입어보기`} onClick={() => tryOn(item.key)}>입어보기</button>
              <button type="button" disabled={has || left > 0 || !!busy} onClick={() => buy(item)}>
                {has ? '보유 중' : busy === item.key ? '사는 중…' : left > 0 ? `${left.toLocaleString()}P 부족` : '사기'}
              </button>
              </div>
            </div>
          </li>;
        })}
      </ul>
    </section>}

    {KINDS.map(({ kind, title, note }) => {
      const list = shop.filter(i => i.key.startsWith(`${kind}:`) && !mythic.includes(i));
      if (!list.length) return null;
      return <section key={kind} className="ps-section">
        <div className="ps-section-head"><h2>{title}</h2><span>{note}</span></div>
        <Shelf label={title}>
          {list.map(item => {
            const d = describeItem(item.key);
            const has = owned.includes(item.key);
            const short = s.balance < item.price;
            return <li key={item.key} className={`ps-item${has ? ' owned' : ''}${d.rarity ? ` ${rarityClass(d.rarity)}` : ''}`}>
              {!has && goalButton(item.key, d.label)}
              {d.rarity && <span className="ps-rarity">{d.rarity}</span>}
              <div className="ps-preview" style={d.color ? { '--swatch': d.color, ...(d.swatch && { '--swatch-bg': d.swatch }) } : undefined} aria-hidden="true">
                {kind === 'avatar' && <span className={`ps-emoji${d.rarity ? ` avatar-${rarityClass(d.rarity)}` : ''}`}>{d.value}</span>}
                {kind === 'theme' && <span className="ps-swatch" />}
                {kind === 'frame' && <span className={`pf-avatar frame-${d.value}`} style={{ '--pf-size': '44px' }}>🍪</span>}
              </div>
              <b>{d.label}</b>
              <span className="ps-price">{item.price.toLocaleString()}P</span>
              <button type="button" className="ds-btn ds-btn--ghost ds-btn--sm" aria-label={`${d.label} 입어보기`} onClick={() => tryOn(item.key)}>입어보기</button>
              <button type="button" className={`ds-btn ds-btn--sm ${has ? 'ds-btn--ghost' : 'ds-btn--secondary'}`} disabled={has || short || !!busy} onClick={() => buy(item)}>
                {has ? '보유 중' : busy === item.key ? '사는 중…' : short ? `${(item.price - s.balance).toLocaleString()}P 부족` : '사기'}
              </button>
            </li>;
          })}
        </Shelf>
      </section>;
    })}
    {trying && s && <ShopTryOn tried={tried} shop={s.shop} owned={owned} balance={s.balance} busy={busy} message={message} buy={buy} takeOff={takeOff} onClose={() => setTrying(false)} />}
  </div>;
}
