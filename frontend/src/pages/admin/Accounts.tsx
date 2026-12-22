import { useMemo, useState } from 'react';
import { Panel } from '../../components/AdminDashboard';
import { companyName, fmtAt } from './format';
import { Bar, Tile } from './parts';
import type { AccountRow, SystemData } from './types';

const SORTS: Record<string, [string, (a: AccountRow, b: AccountRow) => number]> = {
  joined: ['가입 최신순', (a, b) => (b.id || 0) - (a.id || 0)],
  login: ['마지막 로그인순', (a, b) => String(b.lastLoginAt || '').localeCompare(String(a.lastLoginAt || ''))],
  studied: ['학습 문제 많은 순', (a, b) => (b.studied || 0) - (a.studied || 0)],
  answers: ['채점 많은 순', (a, b) => (b.answers || 0) - (a.answers || 0)],
};

const TIER_LABELS: Record<string, string> = { BRONZE: '동', SILVER: '은', GOLD: '금', DIAMOND: '다이아', RUBY: '루비' };

export function AccountNumbers({ sys }: { sys: SystemData }) {
  const { accounts, grading } = sys;
  return (
    <div className="ad-kpis">
      <Tile k="계정" v={accounts.total} sub={`최근 24시간 가입 ${accounts.joined24h}, 7일 ${accounts.joined7d}`} />
      <Tile k="살아 있는 로그인" v={accounts.sessions} unit="개" sub="로그아웃하지 않은 기기 수" />
      <Tile k="면접 답변 채점" v={grading.total} unit="건" sub={`로그인 없이 ${grading.anonymous}건`} />
      <Tile k="채점 평균" v={grading.avgScore ?? '–'} unit="점" sub={`최근 24시간 ${grading.last24h}건, 7일 ${grading.last7d}건`} />
    </div>
  );
}

export default function Accounts({ sys }: { sys: SystemData }) {
  const { accounts, grading, examSync } = sys;
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('joined');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.users.filter(u => !q || String(u.nickname).toLowerCase().includes(q)).sort(SORTS[sort][1]);
  }, [accounts.users, query, sort]);
  const maxGrade = Math.max(1, ...Object.values(grading.grades));
  return (
    <>
      <Panel title="계정 목록">
        <div className="admin-filter">
          <input type="search" aria-label="닉네임 검색" placeholder="닉네임 검색" value={query} onChange={e => setQuery(e.target.value)} />
          <select aria-label="정렬" value={sort} onChange={e => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <span className="exam-note" role="status">{query.trim() ? `${accounts.users.length}명 중 ${shown.length}명` : `${accounts.users.length}명`}</span>
        </div>
        {accounts.users.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>닉네임</th><th>등급</th><th>가입</th><th>마지막 로그인</th><th>로그인 기기</th><th>학습 문제</th><th>북마크</th><th>채점</th><th>채점 평균</th><th>기출 저장</th><th>마지막 기출 저장</th></tr></thead>
              <tbody>
                {shown.map(u => (
                  <tr key={u.id}>
                    <td>{u.nickname}</td>
                    <td>{TIER_LABELS[u.tier] || '–'}</td>
                    <td>{fmtAt(u.joinedAt)}</td>
                    <td>{fmtAt(u.lastLoginAt)}</td>
                    <td className="num">{u.sessions}</td>
                    <td className="num">{u.studied}</td>
                    <td className="num">{u.bookmarks}</td>
                    <td className="num">{u.answers}</td>
                    <td className="num">{u.avgScore == null ? '–' : u.avgScore}</td>
                    <td className="num">{u.examBanks}</td>
                    <td>{fmtAt(u.lastExamSaveAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">아직 가입한 계정이 없습니다.</p>}
        {accounts.users.length > 0 && shown.length === 0 && <p className="exam-note">검색 결과가 없습니다.</p>}
        <p className="exam-note">최근에 가입한 순서로 200명까지 보여줍니다. 마지막 로그인은 로그아웃하지 않은 기기 기준이라, 모두 로그아웃한 계정은 "–"로 나옵니다.</p>
      </Panel>

      <Panel title="기출 풀이 기록을 계정에 저장한 문제은행">
        {examSync.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>문제은행</th><th>계정 수</th></tr></thead>
              <tbody>
                {examSync.map(r => <tr key={r.company}><td>{companyName(r.company)}</td><td className="num">{r.count}</td></tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">아직 계정에 저장된 기출 풀이 기록이 없습니다.</p>}
      </Panel>

      <Panel title="면접 답변 채점 등급 분포">
        <div className="exam-table-wrap">
          <table className="exam-table admin-table">
            <thead><tr><th>등급</th><th>건수</th><th className="admin-barcol">분포</th></tr></thead>
            <tbody>
              {Object.entries(grading.grades).map(([g, n]) => (
                <tr key={g}>
                  <td>{g}</td>
                  <td className="num">{n}</td>
                  <td className="admin-barcol"><Bar ratio={n / maxGrade} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="최근 채점">
        {grading.recent.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>시각</th><th>닉네임</th><th>문제</th><th>점수</th></tr></thead>
              <tbody>
                {grading.recent.map((r, i) => (
                  <tr key={i}>
                    <td>{fmtAt(r.at)}</td>
                    <td>{r.nickname || '비로그인'}</td>
                    <td>{r.question}</td>
                    <td className="num">{r.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">아직 채점 기록이 없습니다.</p>}
      </Panel>

      <Panel title="채점이 많은 문제">
        {grading.topQuestions.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>문제</th><th>채점</th><th>평균 점수</th></tr></thead>
              <tbody>
                {grading.topQuestions.map(r => (
                  <tr key={r.question}>
                    <td>{r.question}</td>
                    <td className="num">{r.count}</td>
                    <td className="num">{r.avgScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">아직 채점 기록이 없습니다.</p>}
      </Panel>
    </>
  );
}
