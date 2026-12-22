import { Panel } from '../../components/AdminDashboard';
import { fmtAt } from './format';
import { Tile } from './parts';
import type { MailFailuresData } from './types';

// 메일 발송 실패 현황: 최근 실패 건수와 어떤 메일(받는 주소 · 종류 · 제목)이 왜 실패했는지
export default function MailFailures({ data }: { data: MailFailuresData }) {
  const kinds = Object.entries(data.byKind || {});
  return (
    <>
      <h2 className="ad-heading">메일 발송 실패</h2>
      <div className="ad-kpis">
        <Tile k="최근 24시간" v={data.last24h} unit="건" sub="실패한 메일 수" />
        <Tile k="최근 7일" v={data.last7d} unit="건" sub="실패한 메일 수" />
        <Tile k="최근 30일" v={data.last30d} unit="건" sub={kinds.length ? kinds.map(([kind, n]) => `${kind} ${n}`).join(', ') : '실패 없음'} />
      </div>
      <Panel title="최근 실패">
        {data.recent.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>시각</th><th>종류</th><th>받는 주소</th><th>제목</th><th>원인</th></tr></thead>
              <tbody>
                {data.recent.map((r, i) => <tr key={i}><td>{fmtAt(r.at)}</td><td>{r.kind}</td><td>{r.to}</td><td>{r.subject}</td><td>{r.reason}</td></tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">최근 30일 동안 발송에 실패한 메일이 없습니다.</p>}
        <p className="exam-note">최근 100건까지 보여 줍니다. 실패한 학습 메일은 보낸 것으로 치지 않고 같은 날 10시에 한 번 더 시도하며, 3번 연속 실패하면 그날은 쉬고 다음 평일에 다시 시도합니다. 실패 기록은 30일 뒤 지워집니다.</p>
      </Panel>
    </>
  );
}
