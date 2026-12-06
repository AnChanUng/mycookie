import { AI_SECTIONS, AI_QUESTIONS } from '../data/aiQuestions';
import { BankHeader, BankTable, ContinueStrip } from '../components/BankTable';
import { recentScore } from '../bankRecords';

// AI 첫 화면. 전체 문제집 한 줄에서 모의고사나 영역 고르기로 바로 풀고, 아래 과목 줄은 그 과목만 바로 푼다.
// 과목 이름의 가운데점은 화면에서 쉼표로 바꿔 보여 준다
const plain = s => s.replace(/\s*·\s*/g, ', ');

export default function AiPage() {
  const groups = [
    {
      title: '전체 문제집',
      note: '세 과목을 섞어 풀거나 영역을 골라 풀어요',
      rows: [{ bank: 'ai', to: '/ai/ai', title: 'AI 전체 문제집', topics: Object.values(AI_SECTIONS).map(s => s.short), count: `${AI_QUESTIONS.length}문제` }],
    },
    {
      title: '과목별로 풀기',
      note: '한 과목에 집중해요',
      rows: Object.entries(AI_SECTIONS).map(([key, s]) => ({
        key, title: plain(s.name), topics: s.sub.split(/\s*·\s*/), count: `${s.count}문제`,
        actions: [{ label: '바로 풀기', to: `/ai/ai?sec=${key}`, primary: true }],
      })),
    },
  ];
  const sc = recentScore('ai');
  const stats = [
    { value: Object.keys(AI_SECTIONS).length, label: '과목' },
    { value: AI_QUESTIONS.length, label: '문제' },
    { value: sc ? `${sc.pct}점` : '–', label: '최근 모의고사' },
  ];
  return <div className="fade-in">
    <BankHeader tone="var(--tone-ai)" eyebrow="AI" title="AI 문제집" stats={stats} />
    <ContinueStrip within={['/ai/']} />
    <BankTable groups={groups} />
  </div>;
}
