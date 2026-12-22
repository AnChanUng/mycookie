import { useEffect, useState } from 'react';
import api from '../../api';
import { Panel } from '../../components/AdminDashboard';
import { adminHeaders } from './adminKey';
import type { SecurityEventRow } from './types';

export default function SecurityPanel({ adminKey, revision }: { adminKey: string; revision: number }) {
  const [events, setEvents] = useState<SecurityEventRow[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/admin/security', { headers: adminHeaders(adminKey), signal: controller.signal, timeout: 90000 })
      .then(({ data }) => { if (!controller.signal.aborted) { setEvents(data); setError(false); } })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [adminKey, revision]);
  const reasons: Record<string, string> = { DECLARED_AUTOMATION: '자동화 도구 표기, 크롤링 가능성', ADMIN_DENIED: '관리자 접근 거부', PROBE: '민감 경로 탐색', BANNED: '자동 임시 차단(반복 위반)', RATE_AUTH: '로그인, 가입 과다 요청', RATE_CONTENT: '질문 대량 조회', RATE_CODE: '코드 실행 과다 요청', RATE_CHAT: '챗봇 과다 요청', RATE_GENERAL: 'API 과다 요청' };
  return <section aria-label="보안 및 크롤링 의심 기록">
    <Panel title="보안, 크롤링 의심 기록">
      <p className="exam-note">새 백엔드 적용 이후 API 요청 중 탐색, 과다 요청, 자동화 도구 표기를 기록합니다. 최근 7일, 최신 200건을 표시하며 동일 IP, 사유는 분당 한 번 표본으로 남깁니다. IP는 사람의 신원이 아니며, User-Agent도 위조할 수 있습니다.</p>
      <p className="exam-note">첫 HTML이나 정적 파일만 가져가는 요청은 여기에 남지 않으니 홈서버의 nginx 로그에서 확인하세요. 과거 미수집 기록은 여기서 복원할 수 없습니다.</p>
      {error ? <p role="alert">보안 기록을 불러오지 못했습니다. 새 백엔드 배포 후 새로고침해 주세요.</p> : !events ? <p role="status">보안 기록을 불러오는 중…</p> : !events.length ? <p>기록된 의심 요청이 없습니다. 크롤링이 전혀 없었다는 의미는 아닙니다.</p> : <div className="exam-table-wrap"><table className="exam-table admin-table">
        <thead><tr><th>한국 시간</th><th>IP</th><th>사유</th><th>경로</th><th>응답</th><th>분당 API 요청</th><th>User-Agent</th></tr></thead>
        <tbody>{events.map(event => <tr key={event.id}><td>{new Date(event.occurredAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</td><td>{event.ip}</td><td>{reasons[event.reason] || event.reason}</td><td>{event.method} {event.path}</td><td>{event.reason === 'DECLARED_AUTOMATION' ? '감지' : event.status}</td><td>{event.requestsInWindow || '—'}</td><td style={{ maxWidth: 280, overflowWrap: 'anywhere' }}>{event.userAgent}</td></tr>)}</tbody>
      </table></div>}
    </Panel>
  </section>;
}
