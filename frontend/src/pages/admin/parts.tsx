import { Kpi } from '../../components/AdminDashboard';
import { pageName } from './format';
import type { PathRow } from './types';

// 관리자 탭이 함께 쓰는 작은 조각
export function SysMissing() {
  return <p className="exam-note">계정, 시스템 정보를 불러오지 못했습니다. 백엔드가 아직 이전 버전이면 배포가 끝난 뒤 새로고침해 주세요.</p>;
}

export function Bar({ ratio }: { ratio: number }) {
  return <span className="admin-bar"><i style={{ width: `${Math.round(ratio * 100)}%` }} /></span>;
}

// 대시보드와 같은 숫자 카드. 색은 놓인 순서대로 AdminDashboard.css가 정한다
export function Tile({ k, v, sub, unit = '명' }: { k: string; v?: number | string | null; sub?: string; unit?: string }) {
  return <Kpi label={k} value={v} unit={unit} note={sub} />;
}

export function PathTable({ rows, countLabel, empty }: { rows: PathRow[]; countLabel: string; empty: string }) {
  if (!rows.length) return <p className="exam-note">{empty}</p>;
  return (
    <div className="exam-table-wrap">
      <table className="exam-table admin-table">
        <thead><tr><th>페이지</th><th>{countLabel}</th><th>방문자</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.path}>
              <td>{pageName(r.path)}</td>
              <td className="num">{r.count}</td>
              <td className="num">{r.visitors}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
