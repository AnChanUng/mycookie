import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { account, onAccountChange } from '../sync';
import { visitorId } from '../track';
import { reportSolved } from '../rankReport';
import TierBadge from '../components/TierBadge';
import ProfileAvatar from '../components/ProfileAvatar';
import { usePublicLooks } from '../profileStore';
import { ProfileName } from '../components/ProfilePopover';
import RankMedal from '../components/RankMedal';
import '../components/HomeRank.css';
import './RankPage.css';

// 전체 순위. 첫 화면 순위 카드의 "전체 보기"에서 온다. 푼 문제 수 기준, 같은 문제를 여러 번 풀어도 1문제다
// 순위는 한 번에 받고, 화면에는 PAGE줄씩 그리다가 목록 끝이 보이면 다음 줄을 이어 그린다
const PAGE = 50;
const rankToken = () => account()?.token ?? '';

export default function RankPage() {
  const token = useSyncExternalStore(onAccountChange, rankToken, () => '');
  // 전체 순위는 서버 계산이 오래 걸릴 때가 있어, 첫 화면이 저장해 둔 상위 순위를 먼저 보여 준다
  const [state, setState] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('home-rank:v1'));
      if (cached && Array.isArray(cached.top)) return { loading: true, error: false, token: null, data: cached };
    } catch { /* 저장소를 못 쓰면 빈 화면에서 시작 */ }
    return { loading: true, error: false, token: null, data: null };
  });
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    const controller = new AbortController();
    const headers = { 'X-Visitor-Id': visitorId(), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    reportSolved()
      .then(() => api.get('/rank/solved', { params: { all: true }, headers, signal: controller.signal, timeout: 90000 }))
      .then(({ data }) => {
        if (!controller.signal.aborted) setState({ loading: false, error: false, token, data });
      })
      .catch(() => { if (!controller.signal.aborted) setState(s => ({ loading: false, error: true, token, data: s.data ? { ...s.data, me: null, top: s.data.top.map(row => ({ ...row, me: false })) } : null })); });
    return () => controller.abort();
  }, [token]);

  const current = state.token === token;
  const loading = state.loading || !current;
  const rows = useMemo(() => (state.data?.top || []).map(row => ({ ...row, me: current && row.me })), [state.data, current]);
  const looks = usePublicLooks(rows.map(r => r.nickname));
  const shown = rows.filter(r => r.nickname.toLowerCase().includes(query.trim().toLowerCase()));
  const me = current ? state.data?.me ?? rows.find(row => row.me) : null;
  const rankStatus = loading ? '확인 중' : state.error ? '조회 실패' : '순위 없음';
  const hasMore = shown.length > limit;

  // 목록 끝 표시가 화면 가까이 오면 다음 묶음을 그린다. 한 번 늘린 뒤에는 새 줄이 그려질 때까지 다시 늘리지 않는다
  const sentinel = useRef(null);
  const growing = useRef(false);
  useEffect(() => { growing.current = false; }, [limit]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || growing.current) return;
      growing.current = true;
      setLimit(n => n + PAGE);
    }, { rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, limit]);

  return <div className="rk fade-in">
    <header className="page-header">
      <Link to="/" className="back-link">← 홈으로</Link>
      <h1>전체 순위</h1>
      <p>지금까지 푼 문제 수로 정해요. 같은 문제를 여러 번 풀어도 1문제로 세요.</p>
    </header>

    {state.data && <div className="rk-summary">
      <div><span>참여</span><b>{(state.data.totalSolvers || 0).toLocaleString()}명</b></div>
      <div><span>함께 푼 문제</span><b>{(state.data.totalSolved || 0).toLocaleString()}</b></div>
      <div><span>내 순위</span><b className={me ? undefined : 'rk-rank-status'}>{me ? `${me.rank}위` : rankStatus}</b></div>
    </div>}

    <input className="rk-search" type="search" placeholder="닉네임 찾기" aria-label="닉네임 찾기" value={query} onChange={e => { setQuery(e.target.value); setLimit(PAGE); }} />

    <div className="hr rk-card">
      {loading && <p className={state.data ? 'rk-loading' : 'hr-empty'} role="status">{state.data ? '전체 순위를 불러오는 중… 지금은 상위 순위만 보여요.' : '순위를 불러오는 중… 서버가 깨어나는 데 시간이 걸릴 수 있어요.'}</p>}
      {current && state.error && <p className="hr-empty" role="alert">순위를 불러오지 못했어요. 새로고침해 주세요.</p>}
      {state.data && !loading && !shown.length && <p className="hr-empty">찾는 닉네임이 없어요.</p>}
      <ol className="hr-list rk-list">
        {shown.slice(0, limit).map(r => <li key={`${r.rank}-${r.nickname}`} className={`hr-row rk-row${r.me ? ' me' : ''}${r.rank <= 3 ? ` t${r.rank}` : ''}`} value={r.rank}>
          <span className="hr-rank"><RankMedal rank={r.rank} /></span>
          <TierBadge tier={r.tier} division={r.division} />
          <span className="hr-name"><ProfileAvatar look={looks[r.nickname]} size={24} /><ProfileName nickname={r.nickname} />{r.me && <em>나</em>}</span>
          <span className="rk-tier">{r.tierName}</span>
          <b className="hr-count">{Number(r.count).toLocaleString()}<small>문제</small></b>
        </li>)}
      </ol>
    </div>
    {hasMore && <div ref={sentinel} className="rk-more" role="status">
      <span className="rk-spinner" aria-hidden="true" />다음 순위를 보여 주는 중… ({limit.toLocaleString()}/{shown.length.toLocaleString()})
      {!('IntersectionObserver' in window) && <button type="button" onClick={() => setLimit(n => n + PAGE)}>더 보기</button>}
    </div>}
    {!hasMore && !state.loading && shown.length > PAGE && <p className="rk-end">{query.trim() ? `찾은 ${shown.length.toLocaleString()}명을 모두 봤어요.` : `${shown.length.toLocaleString()}명 모두 봤어요.`}</p>}
  </div>;
}
