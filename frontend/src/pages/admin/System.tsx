import { Panel } from '../../components/AdminDashboard';
import { count, fmtAt, fmtUptime } from './format';
import { Bar, Tile } from './parts';
import type { SystemData } from './types';

const TABLE_NAMES: Record<string, string> = {
  users: '계정', auth_tokens: '로그인 토큰', usage_events: '이용 기록 (열람 + 풀이 완료)', answers: '면접 답변 채점',
  exam_progress: '기출 풀이 저장', user_question_progress: '문제별 학습, 북마크', questions: '면접 문제', categories: '면접 카테고리',
};

export default function System({ sys, events }: { sys: SystemData; events: number }) {
  const { server, database, chat } = sys;
  const maxRows = Math.max(1, ...Object.values(database.tables));
  return (
    <>
      <h2 className="ad-heading">서버</h2>
      <div className="ad-kpis">
        <Tile k="서버 가동 시간" v={fmtUptime(server.uptimeSeconds)} unit="" sub={`${fmtAt(server.startedAt)}에 시작`} />
        <Tile k="메모리 사용" v={server.memoryUsedMb} unit="MB" sub={`최대 ${server.memoryMaxMb} MB`} />
        <Tile k="스레드" v={server.threads} unit="개" sub={`CPU ${server.processors}개${server.loadAverage == null ? '' : `, 부하 ${server.loadAverage}`}`} />
        <Tile k="Java" v={server.java} unit="" sub="실행 중인 JVM 버전" />
      </div>

      <h2 className="ad-heading">데이터베이스</h2>
      <div className="ad-kpis">
        <Tile k="연결" v={database.up ? '정상' : '실패'} unit="" sub={database.up ? `응답 ${database.pingMs}ms` : 'select 1 이 실패했습니다'} />
        <Tile k="DB 크기" v={database.sizeMb ?? '–'} unit="MB" sub="PostgreSQL 전체 크기" />
        <Tile k="이용 기록" v={events} unit="건" sub="열람 + 풀이 완료 전체" />
      </div>
      <Panel title="테이블별 행 수">
        <div className="exam-table-wrap">
          <table className="exam-table admin-table">
            <thead><tr><th>테이블</th><th>내용</th><th>행 수</th><th className="admin-barcol">비중</th></tr></thead>
            <tbody>
              {Object.entries(database.tables).map(([name, rows]) => (
                <tr key={name}>
                  <td className="num">{name}</td>
                  <td>{TABLE_NAMES[name] || ''}</td>
                  <td className="num">{count(rows)}</td>
                  <td className="admin-barcol"><Bar ratio={rows / maxRows} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <h2 className="ad-heading">쿠키 도우미</h2>
      <div className="ad-kpis">
        <Tile k="AI 응답" v={chat.aiReplies} unit="회" sub={chat.geminiConfigured ? 'Gemini가 답한 횟수' : 'GEMINI_API_KEY가 설정되지 않았습니다'} />
        <Tile k="검색 답변" v={chat.fallbackReplies} unit="회" sub="Gemini 없이 문제 검색으로 답한 횟수" />
        <Tile k="Gemini 오류" v={chat.geminiErrors} unit="회" sub={chat.lastErrorAt ? `마지막 ${fmtAt(chat.lastErrorAt)}, ${chat.lastError}` : '오류 없음'} />
        <Tile k="전체 응답" v={chat.aiReplies + chat.fallbackReplies} unit="회" sub={`마지막 대화 ${fmtAt(chat.lastChatAt)}, 내용은 저장하지 않습니다`} />
      </div>
      <p className="exam-note">챗봇 숫자는 메모리에만 있어서 서버가 다시 시작하면 0부터 셉니다.</p>
    </>
  );
}
