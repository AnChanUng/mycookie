import { useState } from 'react';
import api from '../../api';
import { Panel } from '../../components/AdminDashboard';
import { adminHeaders } from './adminKey';
import { fmtAt, pageName } from './format';
import { Tile } from './parts';
import type { ReportRow, ReportsData } from './types';

const REPORT_KINDS: Record<string, string> = { answer: '정답 오류', typo: '오타', explain: '해설 문제', etc: '기타' };

export default function Reports({ reports, adminKey, onChange }: { reports: ReportsData; adminKey: string; onChange: (next: ReportsData) => void }) {
  const [busy, setBusy] = useState(0);

  const mark = (item: ReportRow) => {
    setBusy(item.id);
    api.post(`/admin/reports/${item.id}`, { handled: !item.handled }, { headers: adminHeaders(adminKey), timeout: 60000 })
      .then(res => onChange({
        ...reports,
        open: reports.open + (res.data.handled ? -1 : 1),
        items: reports.items.map(r => (r.id === item.id ? res.data : r)),
      }))
      .catch(() => {})
      .finally(() => setBusy(0));
  };

  return (
    <>
      <div className="ad-kpis">
        <Tile k="처리할 제보" v={reports.open} unit="건" sub="아직 확인하지 않은 제보" />
        <Tile k="최근 7일" v={reports.last7d} unit="건" sub="이 기간에 들어온 제보" />
        <Tile k="전체 제보" v={reports.total} unit="건" sub="처리한 것까지 모두" />
      </div>

      <Panel title="제보 목록">
        {reports.items.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>시각</th><th>문제은행</th><th>문제</th><th>종류</th><th>내용</th><th>처리</th></tr></thead>
              <tbody>
                {reports.items.map(r => (
                  <tr key={r.id} className={r.handled ? 'admin-done' : ''}>
                    <td>{fmtAt(r.at)}</td>
                    <td>{pageName(r.path)}</td>
                    <td className="num" title={r.questionText || ''}>{r.questionId}</td>
                    <td>{REPORT_KINDS[r.kind] || r.kind}</td>
                    <td className="admin-msg">{r.message || '–'}</td>
                    <td>
                      <button type="button" className="exam-btn sm" disabled={busy === r.id} onClick={() => mark(r)}>
                        {r.handled ? '되돌리기' : '처리함'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">아직 들어온 제보가 없습니다.</p>}
        <p className="exam-note">문제 ID에 마우스를 올리면 지문 앞부분이 보입니다. 같은 문제에 처리 안 된 제보가 있으면 중복 제보는 쌓이지 않습니다.</p>
      </Panel>

      {reports.top.length > 0 && (
        <Panel title="제보가 많은 문제">
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>문제</th><th>문제은행</th><th>제보</th></tr></thead>
              <tbody>
                {reports.top.map(r => (
                  <tr key={`${r.path}:${r.questionId}`}>
                    <td className="num">{r.questionId}</td>
                    <td>{pageName(r.path)}</td>
                    <td className="num">{r.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}
