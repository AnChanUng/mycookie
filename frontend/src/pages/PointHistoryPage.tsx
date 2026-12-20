import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { account, onAccountChange } from '../sync';
import { membershipHeaders } from '../membership';
import { describeItem } from '../data/profileOptions';
import './PointShopPage.css';

// 포인트 내역. 상점의 내 포인트에서 들어온다. 최근 것부터 30개씩 날짜별로 묶어 보여 준다
const REASONS = {
  ATTEND: { icon: '📅', label: '출석' }, SOLVED: { icon: '✏️', label: '문제 풀이' }, TIER_UP: { icon: '🏅', label: '승급' },
  QUEST: { icon: '🎯', label: '퀘스트' }, PURCHASE: { icon: '🛍️', label: '상점 구매' },
};
const TYPES = [['all', '전체'], ['earned', '받은 포인트'], ['spent', '쓴 포인트']];
const snapshot = () => account()?.token || '';
const dayOf = at => new Date(at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
const timeOf = at => new Date(at).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' });

// 한 줄의 제목. 산 아이템은 이름으로, 예전 기록의 가운뎃점은 쉼표로 바꿔 보여 준다
function titleOf({ reason, memo }) {
  if (reason === 'PURCHASE' && /^(avatar|theme|frame):/.test(memo || '')) return describeItem(memo).label;
  return (memo || REASONS[reason]?.label || '포인트').replace(/\s*\u00b7\s*/g, ', ');
}

function byDay(entries) {
  const days = [];
  for (const entry of entries) {
    const day = dayOf(entry.at);
    if (days.at(-1)?.day !== day) days.push({ day, entries: [] });
    days.at(-1).entries.push(entry);
  }
  return days;
}

// 계정이 바뀌면 key가 바뀌어 앞 사람의 내역 없이 처음부터 그린다
export default function PointHistoryPage() {
  const token = useSyncExternalStore(onAccountChange, snapshot, () => '');
  return <History key={token} token={token} />;
}

function History({ token }: { token: string }) {
  const [data, setData] = useState({ entries: [], next: null, balance: null, loading: true, error: '' });
  // 무엇을 어디서부터 읽을지. 종류를 바꾸면 처음부터 다시 읽는다
  const [request, setRequest] = useState({ type: 'all', before: null });

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    const params = { type: request.type, ...(request.before && { before: request.before }) };
    api.get('/points/history', { params, headers: membershipHeaders(), signal: controller.signal, timeout: 30000 })
      .then(({ data: page }) => setData(d => ({ entries: request.before ? [...d.entries, ...page.entries] : page.entries, next: page.next, balance: page.balance, loading: false, error: '' })))
      .catch(() => { if (!controller.signal.aborted) setData(d => ({ ...d, loading: false, error: '포인트 내역을 불러오지 못했어요.' })); });
    return () => controller.abort();
  }, [token, request]);

  const load = next => {
    setData(d => ({ ...d, ...(next.before ? {} : { entries: [], next: null }), loading: true, error: '' }));
    setRequest({ ...next });
  };

  return <div className="ps ph fade-in">
    <header className="page-header">
      <Link to="/shop" className="back-link">← 포인트 상점</Link>
      <h1>포인트 내역</h1>
    </header>

    {!token ? <div className="ps-card ps-empty">
      <p>포인트 내역은 로그인하면 볼 수 있어요.</p>
      <Link to="/account#settings" className="ds-btn ds-btn--primary ds-btn--sm">로그인하기</Link>
    </div> : <>
      <div className="ph-top">
        <div className="ps-balance"><span>내 포인트</span><strong>{data.balance == null ? '…' : data.balance.toLocaleString()}<small>P</small></strong></div>
        <fieldset className="ph-types">
          <legend className="sr-only">내역 종류</legend>
          {TYPES.map(([id, label]) => <label key={id}><input type="radio" name="point-type" checked={request.type === id} onChange={() => load({ type: id, before: null })} /><span>{label}</span></label>)}
        </fieldset>
      </div>

      {byDay(data.entries).map(({ day, entries }) => <section key={day} className="ph-day" aria-label={day}>
        <h2>{day}</h2>
        <ul>
          {entries.map(h => {
            const reason = REASONS[h.reason] || { icon: '🪙', label: h.reason };
            return <li key={h.id}>
              <span className="ph-icon" aria-hidden="true">{reason.icon}</span>
              <div><b>{titleOf(h)}</b><small>{reason.label}, <time dateTime={h.at}>{timeOf(h.at)}</time></small></div>
              <strong className={h.amount < 0 ? 'minus' : ''}>{h.amount > 0 ? '+' : ''}{h.amount.toLocaleString()}P</strong>
            </li>;
          })}
        </ul>
      </section>)}

      {data.error && <p className="ps-message bad" role="alert">{data.error} <button type="button" className="ph-retry" onClick={() => load(request)}>다시 시도</button></p>}
      {data.loading && <p className="ps-none" role="status">불러오는 중…</p>}
      {!data.loading && !data.error && !data.entries.length && <p className="ph-none">{request.type === 'spent' ? '아직 쓴 포인트가 없어요.' : '아직 포인트 내역이 없어요. 문제를 풀면 여기에 쌓여요.'}</p>}
      {!data.loading && !data.error && data.next && <button type="button" className="ds-btn ds-btn--ghost ph-more" onClick={() => load({ ...request, before: data.next })}>더 보기</button>}
    </>}
  </div>;
}
