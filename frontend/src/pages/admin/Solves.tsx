import { Panel } from '../../components/AdminDashboard';
import { MODES, fmtAt, fmtDur, pageName, pct } from './format';
import { PathTable } from './parts';
import type { UsageData } from './types';

export default function Solves({ data }: { data: UsageData }) {
  return (
    <>
      <Panel title="풀이 기록">
        {data.solves.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>시각</th><th>방문자</th><th>문제은행</th><th>방식</th><th>점수</th><th>정답률</th><th>소요</th><th>기기</th></tr></thead>
              <tbody>
                {data.solves.map((r, i) => (
                  <tr key={i}>
                    <td>{fmtAt(r.at)}</td>
                    <td className="num">{r.visitor}</td>
                    <td>{pageName(r.path)}</td>
                    <td>{MODES[r.detail] || r.detail || ''}</td>
                    <td className="num">{r.total ? `${r.score} / ${r.total}` : '–'}</td>
                    <td className="num">{r.total ? `${pct(r.score, r.total)}%` : '–'}</td>
                    <td className="num">{fmtDur(r.seconds)}</td>
                    <td>{r.device === 'mobile' ? '모바일' : r.device === 'desktop' ? 'PC' : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">아직 풀이 기록이 없습니다.</p>}
        <p className="exam-note">점수는 이 기능이 배포된 뒤의 풀이부터 기록됩니다. 그 전 기록은 점수 없이 "–"로 나옵니다.</p>
      </Panel>

      <Panel title="문제은행별 평균 점수">
        {data.scores.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>문제은행</th><th>방식</th><th>풀이</th><th>방문자</th><th>평균 정답률</th><th>평균 소요</th></tr></thead>
              <tbody>
                {data.scores.map((r, i) => (
                  <tr key={i}>
                    <td>{pageName(r.path)}</td>
                    <td>{MODES[r.detail] || r.detail || ''}</td>
                    <td className="num">{r.count}</td>
                    <td className="num">{r.visitors}</td>
                    <td className="num">{r.avgPercent}%</td>
                    <td className="num">{fmtDur(r.avgSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">점수가 기록된 풀이가 아직 없습니다.</p>}
      </Panel>

      <Panel title="풀이 완료가 많은 문제은행">
        <PathTable rows={data.exams} countLabel="풀이 완료" empty="아직 풀이 기록이 없습니다." />
      </Panel>
    </>
  );
}
