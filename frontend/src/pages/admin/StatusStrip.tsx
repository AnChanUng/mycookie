import { fmtUptime } from './format';
import type { SystemData } from './types';

// 어느 탭에서든 한 줄로 보이는 상태 표시
export function Health({ sys }: { sys: SystemData | null }) {
  if (!sys) return null;
  const mem = sys.server.memoryMaxMb ? sys.server.memoryUsedMb / sys.server.memoryMaxMb : 0;
  const items = [
    ['cloud', `서버 가동 ${fmtUptime(sys.server.uptimeSeconds)}`],
    [sys.database.up ? 'cloud' : 'error', sys.database.up ? `DB 정상, ${sys.database.pingMs}ms` : 'DB 연결 실패'],
    [mem > 0.85 ? 'error' : 'cloud', `메모리 ${Math.round(mem * 100)}%`],
    [!sys.chat.geminiConfigured ? '' : sys.chat.failures ? 'error' : 'cloud',
      !sys.chat.geminiConfigured ? 'Gemini 키 없음 (챗봇은 저장된 답변만)' : sys.chat.failures ? `챗봇 생성 실패 ${sys.chat.failures}회 (${sys.chat.lastError})` : 'Gemini 정상'],
    [sys.slackEnabled ? 'cloud' : 'off', sys.slackEnabled ? 'Slack 알림 켜짐' : 'Slack 알림 꺼짐'],
  ];
  return (
    <div className="admin-health">
      {items.map(([state, label]) => <span key={label} className={`exam-sync ${state}`}><i />{label}</span>)}
    </div>
  );
}

// 관리자 페이지 바로가기. 스테이징은 늘 보여 주고, 나머지는 서버가 알려 준 주소만 쓴다(Grafana는 서버의 GRAFANA_URL을 설정해야 나온다)
const STAGING_URL = 'https://staging.mycookie.dev';
export function QuickLinks({ links }: { links?: SystemData['links'] }) {
  const items = [['스테이징 사이트', STAGING_URL], ['Grafana 모니터링', links?.grafana], ['GitHub 저장소', links?.repo]].filter(([, url]) => url);
  return (
    <nav className="admin-links" aria-label="바로가기">
      {items.map(([name, url]) => <a key={name} href={url} target="_blank" rel="noopener noreferrer">{name}<span aria-hidden="true">↗</span></a>)}
      {links && !links.grafana && <span>Grafana 주소 미설정(서버 GRAFANA_URL)</span>}
    </nav>
  );
}
