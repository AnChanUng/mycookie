import { Panel } from '../../components/AdminDashboard';
import { fmtAt } from './format';
import type { AuditRow } from './types';

// 관리자 작업 기록(계정 생성, 권한 부여 등). 비밀번호와 키는 남기지 않는다
export default function AuditLog({ rows }: { rows: AuditRow[] }) {
  return (
    <>
      <Panel title="관리자 작업 기록">
        {rows.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>시각</th><th>누가</th><th>작업</th><th>대상</th></tr></thead>
              <tbody>
                {rows.map((r, i) => <tr key={i}><td>{fmtAt(r.at)}</td><td>{r.actor}</td><td>{r.action}</td><td>{r.target || '–'}</td></tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">아직 기록된 작업이 없습니다.</p>}
        <p className="exam-note">최근 100개까지 보여 줍니다. 계정 생성과 권한 부여, 회수가 기록됩니다.</p>
      </Panel>
    </>
  );
}
