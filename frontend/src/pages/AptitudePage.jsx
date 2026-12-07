import { COMPANIES, companyPath } from '../data/examQuestions';
import { ContinueStrip, HubHead, HubNote, HubSection } from '../components/HubList';
import { recentScore, touched } from '../bankRecords';

// NCS와 인적성 첫 화면. 시험마다 한 줄, 버튼 한 번으로 바로 푼다.
// 우리 문제은행이 없는 시험(SKCT, 삼성 GSAT)은 바깥 CBT로 새 탭에서 연다
const BANKS = COMPANIES.filter(c => c.category === 'aptitude' && c.ready);
const plain = s => (s || '').replace(/\s*·\s*/g, ', ');
const roundLabel = (s, i) => `${s.name.match(/(\d+)\s*회/)?.[1] || i + 1}회`;

const bankRow = b => {
  const sc = recentScore(b.key);
  const acts = b.sets?.length
    ? b.sets.map((s, i) => ({ label: roundLabel(s, i), to: `${companyPath(b)}?set=${s.key}`, title: `${b.name} ${s.name}` }))
    : [{ label: '모의고사', to: `${companyPath(b)}?start=exam`, title: `${b.name} 모의고사`, look: 'line' }];
  return { key: b.key, title: b.name, meta: plain(b.meta) || `${b.questions.length}문항`, score: sc && `최근 ${sc.pct}점`, more: companyPath(b), acts };
};

export default function AptitudePage() {
  // 인적성 문제은행이 아직 없으면 문항 수와 풀어 본 문제집 칸은 빼고 보여 준다
  const stats = [
    { value: 2 + BANKS.length + 1, label: '연습할 수 있는 시험' },
    ...(BANKS.length ? [
      { value: BANKS.reduce((s, b) => s + b.questions.length, 0), label: '인적성 문항' },
      { value: BANKS.filter(b => touched(b.key)).length, label: '풀어 본 문제집' },
    ] : []),
  ];
  return (
    <div className="fade-in">
      <HubHead title="NCS와 인적성" lede="시험을 골라 누르면 바로 시작해요." stats={stats} />
      <ContinueStrip within={['/aptitude/']} />
      <HubSection title="직업기초" note="PSAT형 직업기초능력 모의고사" rows={[{
        key: 'ncs', title: 'NCS 직업기초능력', meta: '의사소통, 수리, 문제해결',
        acts: [{ label: 'NCS 풀기', to: '/ncs', look: 'line' }],
      }]} />
      <HubSection title="기업별 인적성검사" note="시간 제한 없이 풀고 영역별 정답률로 약한 곳을 찾아요" rows={BANKS.map(bankRow)} />
      <HubSection title="바깥 CBT" note="링커리어 CBT에서 새 탭으로 열려요" rows={[
        { key: 'skct', title: 'SKCT', meta: 'SK 종합역량검사', acts: [{ label: 'SKCT 풀기', href: 'https://cbt.linkareer.com/exam/detail/1231?tab=COMMUNITY' }] },
        { key: 'gsat', title: '삼성 GSAT', meta: '수리 20문항, 추리 30문항, 60분', acts: [{ label: 'GSAT 풀기', href: 'https://cbt.linkareer.com/exam/detail/1230' }] },
      ]} />
      <HubNote>풀이 기록과 오답은 이 브라우저에 저장됩니다. 문제는 응시 후기로 전해진 시험 구성을 따라 새로 만든 것이며 실제 문항의 복원이 아닙니다.</HubNote>
    </div>
  );
}
