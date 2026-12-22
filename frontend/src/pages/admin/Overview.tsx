import { Panel } from '../../components/AdminDashboard';
import { count } from './format';
import { Bar, Tile } from './parts';
import type { SystemData, UsageData } from './types';

export default function Overview({ data, sys }: { data: UsageData; sys: SystemData | null }) {
  const maxViews = Math.max(1, ...data.daily.map(d => d.views));
  const maxHour = Math.max(1, ...data.hours);
  const deviceTotal = data.devices.reduce((n, d) => n + d.count, 0);
  const mobile = data.devices.find(d => d.device === 'mobile')?.count || 0;
  return (
    <>
      <div className="ad-kpis">
        <Tile k="지금 공부 중" v={data.studying ?? data.active} sub="화면을 열어 둔 방문자 (헤더에도 표시됨)" />
        <Tile k="최근 5분 활동" v={data.active} sub="페이지를 옮기거나 풀이를 끝낸 방문자" />
        <Tile k="오늘 방문자" v={data.today.visitors} sub={`조회 ${count(data.today.views)}회, 풀이 ${count(data.today.exams)}건`} />
        <Tile k="오늘 신규 방문자" v={data.newToday} sub={`재방문 ${Math.max(0, data.today.visitors - data.newToday)}명`} />
      </div>

      <div className="ad-kpis">
        <Tile k="최근 7일 방문자" v={data.week.visitors} sub={`조회 ${count(data.week.views)}회, 풀이 ${count(data.week.exams)}건`} />
        <Tile k={`최근 ${data.days}일 방문자`} v={data.range.visitors} sub={`조회 ${count(data.range.views)}회, 풀이 ${count(data.range.exams)}건`} />
        <Tile k="누적 방문자" v={data.all.visitors} sub={`조회 ${count(data.all.views)}회, 풀이 ${count(data.all.exams)}건`} />
        <Tile k="모바일 비율" v={deviceTotal ? Math.round(mobile / deviceTotal * 100) : '–'} unit="%" sub={`최근 ${data.days}일, 모바일 ${mobile}명, PC ${deviceTotal - mobile}명`} />
      </div>

      {sys && (
        <div className="ad-kpis">
          <Tile k="계정" v={sys.accounts.total} sub={`최근 24시간 가입 ${sys.accounts.joined24h}, 7일 ${sys.accounts.joined7d}`} />
          <Tile k="면접 답변 채점" v={sys.grading.total} unit="건" sub={`최근 24시간 ${sys.grading.last24h}, 7일 ${sys.grading.last7d}`} />
          <Tile k="채점 평균" v={sys.grading.avgScore ?? '–'} unit="점" sub="전체 채점 기록 기준" />
          <Tile k="챗봇 응답" v={sys.chat.aiReplies + sys.chat.savedReplies} unit="회" sub="AI 답변과 저장된 답변, 서버가 마지막으로 시작한 뒤부터" />
        </div>
      )}

      <Panel title="일별 추이">
        <div className="exam-table-wrap">
          <table className="exam-table admin-table">
            <thead><tr><th>날짜</th><th>방문자</th><th>조회</th><th>풀이 완료</th><th className="admin-barcol">조회 추이</th></tr></thead>
            <tbody>
              {data.daily.slice().reverse().map(d => (
                <tr key={d.day}>
                  <td>{d.day}</td>
                  <td className="num">{d.visitors}</td>
                  <td className="num">{d.views}</td>
                  <td className="num">{d.exams}</td>
                  <td className="admin-barcol"><Bar ratio={d.views / maxViews} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="시간대별 열람 (한국 시간)">
        <div className="ad-hour-plot" role="img" aria-label="0시부터 23시까지 시간대별 열람 횟수">
          {data.hours.map((n, h) => (
            <div key={h} className={n > 0 && n === maxHour ? 'peak' : ''} title={`${h}시 ${n}회`}>
              <i style={{ height: `${Math.max(n > 0 ? 4 : 0, Math.round(n / maxHour * 100))}%` }} />
              <span>{h % 3 === 0 ? h : ''}</span>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
