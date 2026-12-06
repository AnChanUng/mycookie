import { Navigate, useParams } from 'react-router-dom';
import { COMPANIES, EXAM_CATEGORIES, SOURCE_KINDS, companyPath } from '../data/examQuestions';
import { BankHeader, BankTable, ContinueStrip } from '../components/BankTable';
import { touched } from '../bankRecords';

const NOTE = (
  <p className="bt-note">
    풀이 기록과 오답은 이 브라우저에 저장됩니다. 다른 기기로 옮기거나 브라우저 데이터를 지우기 전에는 문제집 화면에서 JSON으로 내려받아 두세요.
  </p>
);

// /exam 은 분류(금융공기업 / 공기업)와 과목 연습, /exam/category/:category 는 그 분류의 기업 문제집 표
export default function ExamListPage() {
  const { category: key } = useParams();
  if (!key) return <CategoryPicker />;
  const category = EXAM_CATEGORIES.find(c => c.key === key);
  if (!category || category.key === 'tech') return <Navigate to="/exam" replace />;
  if (category.hub) return <Navigate to={`/${category.hub}`} replace />;
  return <CompanyList category={category} />;
}

const go = (label, to) => [{ label, to, primary: true }];

function CategoryPicker() {
  const categories = EXAM_CATEGORIES.filter(cat => !cat.hub && cat.key !== 'tech');
  const banks = COMPANIES.filter(c => c.ready && categories.some(cat => cat.key === c.category));
  const groups = [
    {
      title: '기업별 기출문제',
      note: '기업을 고르면 회차와 영역을 골라 풀어요',
      rows: categories.map(cat => ({
        key: cat.key, title: cat.name, sub: cat.desc,
        count: `${COMPANIES.filter(c => c.category === cat.key).length}곳`, actions: go('기업 고르기', `/exam/category/${cat.key}`),
      })),
    },
    {
      // 문제 수는 문제은행 데이터를 다 읽어야 나오므로 과목 수와 종류로 적는다
      title: '과목으로 연습하기',
      note: '기업 구분 없이 과목별로 풀어요',
      rows: [
        { key: 'topics', title: '주제별 통합', sub: '기업 구분 없이 과목별로 20문제씩 모아 풀어요', count: '8과목', actions: go('과목 고르기', '/topics') },
        { key: 'calc', title: '계산 무한 연습', topics: ['스케줄링', '페이지 교체', '서브넷'], count: '19종', actions: go('연습하기', '/calc') },
      ],
    },
    {
      // 예전 첫 화면의 "더 많은 연습" 바로가기를 전공필기로 옮겼다
      title: '더 많은 연습',
      rows: [
        { key: 'notes', title: '전공노트', sub: '운영체제, 네트워크, DB 개념을 읽고 문제로 확인해요', count: '', actions: [{ label: '노트 열기', to: '/notes' }] },
        { key: 'duel', title: '친구와 CS 대결', sub: '같은 10문제로 1:1 실시간 대결을 하거나 혼자 풀어요', count: '10문제', actions: [{ label: '대결하기', to: '/duel' }] },
        { key: 'quests', title: '오늘의 퀘스트', sub: '하루 5, 15, 30문제를 풀고 포인트를 받아요', count: '', actions: [{ label: '퀘스트 보기', to: '/quests' }] },
        { key: 'bug', title: '버그 찾기', sub: '코드를 읽고 버그의 원인을 찾아요', count: '', actions: [{ label: '찾으러 가기', to: '/bug-hunt' }] },
      ],
    },
  ];
  const stats = [
    { value: banks.length, label: '기업 문제집' },
    { value: banks.reduce((s, c) => s + c.questions.length, 0), label: '문항' },
    { value: banks.filter(c => touched(c.key)).length, label: '풀어 본 문제집' },
  ];
  return (
    <div className="fade-in">
      <BankHeader tone="var(--tone-exam)" eyebrow="전공필기" title="전공필기 문제집" stats={stats} />
      <ContinueStrip within={['/exam/']} />
      <BankTable groups={groups} label="문제집과 연습" />
    </div>
  );
}

// 복기 자료로 만든 문제은행과 출제범위만 보고 만든 예상문제집을 갈라서 보여 준다
function CompanyList({ category }) {
  const list = COMPANIES.filter(c => c.category === category.key);
  const groups = ['recall', 'predicted']
    .map(kind => ({
      title: SOURCE_KINDS[kind].group,
      note: SOURCE_KINDS[kind].short,
      rows: list.filter(c => (c.source?.kind || 'predicted') === kind).map(c => ({
        bank: c.key, to: companyPath(c), title: c.name, sub: c.meta, count: `${c.questions.length}문항`,
        sets: !!c.sets?.length, disabled: !c.ready,
      })),
    }))
    .filter(g => g.rows.length);
  const ready = list.filter(c => c.ready);
  const stats = [
    { value: ready.length, label: '기업' },
    { value: ready.reduce((s, c) => s + c.questions.length, 0), label: '문항' },
    { value: ready.filter(c => touched(c.key)).length, label: '풀어 본 문제집' },
  ];

  return (
    <div className="fade-in">
      <BankHeader back={{ to: '/exam', label: '전공필기' }} tone="var(--tone-exam)" eyebrow="전공필기" title={`${category.name} 문제집`} stats={stats} />
      <ContinueStrip within={list.map(c => companyPath(c))} />
      <BankTable groups={groups} label="기업" />
      {NOTE}
    </div>
  );
}
