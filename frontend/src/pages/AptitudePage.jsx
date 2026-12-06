import { COMPANIES, companyPath } from '../data/examQuestions';
import { BankHeader, BankTable, ContinueStrip } from '../components/BankTable';
import { touched } from '../bankRecords';

// NCS와 인적성 첫 화면. 기업별 인적성 문제은행을 한 줄씩 두고 바로 시작한다.
// 우리 문제은행이 없는 시험(SKCT, 삼성 GSAT)은 바깥 CBT로 새 탭에서 연다
const BANKS = COMPANIES.filter(c => c.category === 'aptitude' && c.ready);
const plain = s => (s || '').replace(/\s*·\s*/g, ', ');

export default function AptitudePage() {
  const groups = [
    {
      title: '직업기초',
      note: 'PSAT형 직업기초능력 모의고사',
      rows: [{ key: 'ncs', title: 'NCS 직업기초능력', topics: ['의사소통', '수리', '문제해결'], count: '', actions: [{ label: 'NCS 풀기', to: '/ncs', primary: true }] }],
    },
    {
      title: '기업별 인적성검사',
      note: '시간 제한 없이 풀고 영역별 정답률로 약한 곳을 찾아요',
      rows: BANKS.map(b => ({
        bank: b.key, to: companyPath(b), title: b.name,
        topics: Object.values(b.sections).filter(s => !s.extra).map(s => plain(s.name)),
        count: `${b.questions.length}문항`, sets: !!b.sets?.length,
      })),
    },
    {
      title: '바깥 CBT',
      note: '링커리어 CBT에서 새 탭으로 열려요',
      rows: [
        { key: 'skct', title: 'SKCT', sub: 'SK 종합역량검사', count: '', actions: [{ label: 'SKCT 풀기', href: 'https://cbt.linkareer.com/exam/detail/1231?tab=COMMUNITY' }] },
        { key: 'gsat', title: '삼성 GSAT', topics: ['수리 20문항', '추리 30문항', '60분'], count: '', actions: [{ label: 'GSAT 풀기', href: 'https://cbt.linkareer.com/exam/detail/1230' }] },
      ],
    },
  ];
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
      <BankHeader tone="var(--tone-aptitude)" eyebrow="취업 준비" title="NCS와 인적성" stats={stats} />
      <ContinueStrip within={['/aptitude/']} />
      <BankTable groups={groups} label="시험" />
      <p className="bt-note">풀이 기록과 오답은 이 브라우저에 저장됩니다. 문제는 응시 후기로 전해진 시험 구성을 따라 새로 만든 것이며 실제 문항의 복원이 아닙니다.</p>
    </div>
  );
}
