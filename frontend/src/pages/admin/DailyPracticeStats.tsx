import { Panel } from '../../components/AdminDashboard';
import { Tile } from './parts';
import type { DailyPracticeData } from './types';

// 학습 메일 연습 반응: 받은 사람 → 화면 열기 → 풀기 시작 → 끝까지. 어느 단계에서 빠지는지 본다(개인 정보 없이 횟수만 센다)
export default function DailyPracticeStats({ data }: { data: DailyPracticeData }) {
  return (
    <>
      <h2 className="ad-heading">학습 메일 연습 반응</h2>
      <div className="ad-kpis">
        <Tile k="구독자" v={data.subscribers} unit="명" sub={`지금까지 받은 메일 ${data.received.toLocaleString()}통`} />
        <Tile k="연습 화면 열기" v={data.opens} unit="회" sub={data.openRate == null ? '아직 보낸 메일 없음' : `받은 메일의 ${data.openRate}%`} />
        <Tile k="풀기 시작" v={data.starts} unit="회" sub="한 문제라도 답한 수, 새로 세기 시작함" />
        <Tile k="끝까지 풀기" v={data.finishes} unit="회" sub={data.rate == null ? '아직 연 사람 없음' : `화면을 연 횟수의 ${data.rate}%`} />
      </div>
      <Panel title="세트별 반응">
        {data.sets.length ? (
          <div className="exam-table-wrap">
            <table className="exam-table admin-table">
              <thead><tr><th>세트</th><th>주제</th><th>받은 사람</th><th>열기</th><th>시작</th><th>끝까지</th><th>완주율</th></tr></thead>
              <tbody>
                {data.sets.map(r => <tr key={r.day}><td className="num">{r.day}</td><td>{r.theme}</td><td className="num">{r.received}</td><td className="num">{r.opens}</td><td className="num">{r.starts ?? '–'}</td><td className="num">{r.finishes}</td><td className="num">{r.rate == null ? '–' : `${r.rate}%`}</td></tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="exam-note">아직 보낸 학습 메일이 없습니다.</p>}
        <p className="exam-note">받은 사람은 지금 구독 중인 사람만 셉니다. 같은 사람이 여러 번 열면 그만큼 늘어납니다. 구독자 수가 적을 때는 숫자가 크게 흔들립니다.</p>
      </Panel>
    </>
  );
}
