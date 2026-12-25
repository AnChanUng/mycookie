import { AI_SECTIONS, AI_QUESTIONS, AI_OLD_SIZE } from '../data/aiQuestions';
import { HubHead, HubSection } from '../components/HubList';
import { examSize, recentScore } from '../bankRecords';

// AI 첫 화면. 전체 모의고사나 과목 하나를 버튼 한 번으로 바로 푼다.
// 과목 이름의 가운데점은 화면에서 쉼표로 바꿔 보여 준다
const plain = s => s.replace(/\s*·\s*/g, ', ');

export default function AiPage() {
  const sc = recentScore('ai', h => examSize({ questions: AI_QUESTIONS, oldSize: AI_OLD_SIZE }, h));
  const stats = [
    { value: Object.keys(AI_SECTIONS).length, label: '과목' },
    { value: AI_QUESTIONS.length, label: '문제' },
    { value: sc ? `${sc.pct}점` : '–', label: '최근 모의고사' },
  ];
  const whole = {
    key: 'ai', title: 'AI 전체 모의고사', meta: `${AI_QUESTIONS.length}문제, ${Object.values(AI_SECTIONS).map(s => s.short).join(', ')}`,
    score: sc && `최근 ${sc.pct}점`, more: '/ai/ai',
    acts: [{ label: '모의고사', to: '/ai/ai?start=exam', title: 'AI 전체 모의고사', look: 'line' }],
  };
  const subjects = Object.entries(AI_SECTIONS).map(([key, s]) => ({
    key, title: plain(s.name), meta: `${s.count}문제, ${plain(s.sub)}`,
    acts: [{ label: '바로 풀기', to: `/ai/ai?sec=${key}`, title: `${plain(s.name)} 바로 풀기`, look: 'line' }],
  }));
  return <div className="fade-in">
    <HubHead title="AI" stats={stats} />
    <HubSection title="전체 문제집" rows={[whole]} />
    <HubSection title="과목별로 풀기" rows={subjects} />
  </div>;
}
