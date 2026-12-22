import { Panel } from '../../components/AdminDashboard';
import { CORNERS, MODES, cornerButton, fmtAt, pageName } from './format';
import { PathTable } from './parts';
import type { UsageData } from './types';

export default function Visitors({ data }: { data: UsageData }) {
  return (
    <>
      <Panel title="방문자별 현황">
        <div className="exam-table-wrap">
          <table className="exam-table admin-table">
            <thead><tr><th>방문자</th><th>열람</th><th>풀이</th><th>평균 정답률</th><th>첫 방문</th><th>마지막 활동</th></tr></thead>
            <tbody>
              {data.visitors.map(v => (
                <tr key={v.visitor + v.firstAt}>
                  <td className="num">{v.visitor}</td>
                  <td className="num">{v.views}</td>
                  <td className="num">{v.exams}</td>
                  <td className="num">{v.avgPercent == null ? '–' : `${v.avgPercent}%`}</td>
                  <td>{fmtAt(v.firstAt)}</td>
                  <td>{fmtAt(v.lastAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="exam-note">최근 {data.days}일 안에 활동한 방문자 중 마지막 활동이 최근인 순서로 50명까지 보여줍니다.</p>
      </Panel>

      <Panel title="유입 경로">
        {data.referrers.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>들어온 곳</th><th>횟수</th></tr></thead>
              <tbody>
                {data.referrers.map(r => <tr key={r.referrer}><td>{r.referrer}</td><td className="num">{r.count}</td></tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">다른 사이트에서 들어온 기록이 아직 없습니다. 주소를 직접 입력하거나 메신저 앱에서 연 경우는 잡히지 않습니다.</p>}
      </Panel>

      <Panel title="많이 본 페이지">
        <PathTable rows={data.pages} countLabel="조회" empty="아직 기록이 없습니다." />
      </Panel>

      <Panel title="최근 활동">
        <div className="exam-table-wrap">
          <table className="exam-table admin-table">
            <thead><tr><th>시각</th><th>방문자</th><th>종류</th><th>페이지</th></tr></thead>
            <tbody>
              {data.recent.map((r, i) => (
                <tr key={i}>
                  <td>{fmtAt(r.at)}</td>
                  <td className="num">{r.visitor}</td>
                  <td>{r.type === 'exam' ? `풀이 완료, ${MODES[r.detail] || r.detail || ''}${r.total ? `, ${r.score}/${r.total}` : ''}` : r.type === 'click' ? `버튼, ${cornerButton(r.path, r.detail)}` : '열람'}</td>
                  <td>{CORNERS[r.path] || pageName(r.path)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
