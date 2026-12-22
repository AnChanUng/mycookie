import { useState } from 'react';
import api from '../../api';
import { Panel } from '../../components/AdminDashboard';
import { adminHeaders } from './adminKey';
import type { TierInfo } from './types';

// 등급 조정: 닉네임으로 지금 등급을 보고, 최소 등급(시험 · 구매로 생기는 "이 아래로 안 내려가는 등급")을 바꾸거나 지운다.
// 최소 등급이라 푼 문제 수가 더 높은 등급이면 그 등급으로 보인다. 바꾸면 관리자 작업 기록에 남는다
const ADJUST_TIERS = [['AUTO', '문제 수대로(최소 등급 지우기)'], ['BRONZE', '동 쿠키'], ['SILVER', '은 쿠키'], ['GOLD', '금 쿠키'], ['DIAMOND', '다이아 쿠키'], ['RUBY', '루비 쿠키']];
const DIVISION_LABELS = [[5, 'Ⅴ'], [4, 'Ⅳ'], [3, 'Ⅲ'], [2, 'Ⅱ'], [1, 'Ⅰ']];
export default function TierAdjust({ adminKey }: { adminKey: string }) {
  const [nickname, setNickname] = useState('');
  const [current, setCurrent] = useState<TierInfo | null>(null);
  const [tier, setTier] = useState('DIAMOND');
  const [division, setDivision] = useState(5);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const options = { headers: adminHeaders(adminKey), timeout: 60000 };
  const fail = (e: { response?: { data?: { error?: string; message?: string } } }) => setError(e?.response?.data?.error || e?.response?.data?.message || '처리하지 못했어요. 잠시 후 다시 시도해 주세요.');

  const lookup = () => {
    const name = nickname.trim();
    if (!name || busy) return;
    setBusy(true); setError(''); setMessage('');
    api.get('/admin/tier', { ...options, params: { nickname: name } })
      .then(({ data }) => setCurrent(data)).catch(e => { setCurrent(null); fail(e); }).finally(() => setBusy(false));
  };
  const apply = () => {
    if (!current || busy) return;
    const label = tier === 'AUTO' ? '문제 수대로' : `${ADJUST_TIERS.find(t => t[0] === tier)[1]} ${DIVISION_LABELS.find(d => d[0] === division)[1]}`;
    if (!window.confirm(`${current.nickname} 님의 등급을 "${label}"(으)로 바꿀까요?`)) return;
    setBusy(true); setError(''); setMessage('');
    api.post('/admin/tier', { nickname: current.nickname, tier, division: tier === 'AUTO' ? null : division }, options)
      .then(({ data }) => { setCurrent(data); setMessage(`${data.nickname} 님: ${data.before?.tierName} → ${data.tierName}`); })
      .catch(fail).finally(() => setBusy(false));
  };

  return <section aria-label="등급 조정">
    <Panel title="등급 조정">
      <p className="exam-note">최소 등급(승급 시험, 구매로 생긴 등급)을 바꾸거나 지웁니다. 푼 문제 수가 더 높은 등급에 해당하면 그 등급으로 보여요.</p>
      <form className="admin-filter" onSubmit={e => { e.preventDefault(); lookup(); }}>
        <input aria-label="등급을 조정할 닉네임" placeholder="닉네임" maxLength={40} value={nickname} disabled={busy} onChange={e => setNickname(e.target.value)} />
        <button type="submit" className="exam-btn sm" disabled={busy || !nickname.trim()}>조회</button>
      </form>
      {current && <>
        <div className="exam-table-wrap">
          <table className="exam-table admin-table">
            <thead><tr><th>닉네임</th><th>지금 등급</th><th>푼 문제</th><th>최소 등급</th></tr></thead>
            <tbody><tr><td>{current.nickname}</td><td>{current.tierName}</td><td className="num">{Number(current.solvedCount).toLocaleString()}</td><td>{current.floor || '없음'}</td></tr></tbody>
          </table>
        </div>
        <div className="admin-filter">
          <select aria-label="바꿀 등급" value={tier} disabled={busy} onChange={e => setTier(e.target.value)}>
            {ADJUST_TIERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {tier !== 'AUTO' && <select aria-label="바꿀 단계" value={division} disabled={busy} onChange={e => setDivision(Number(e.target.value))}>
            {DIVISION_LABELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>}
          <button type="button" className="exam-btn sm" disabled={busy} onClick={apply}>{busy ? '처리 중…' : '등급 바꾸기'}</button>
        </div>
      </>}
      {message && <p className="exam-note" role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </Panel>
  </section>;
}
