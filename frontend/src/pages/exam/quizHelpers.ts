import { CPP_GROUPS } from '../../data/examQuestions';
import type { ExamAnswer, ExamQuestion, ExamSet, Sections } from './types';

export const CIRC = ['①', '②', '③', '④', '⑤'];

// 단답형·서술형(kind)은 보기 없이 답을 직접 써 보고 모범답안과 비교한다. 답은 'r'(맞음) / 'w'(틀림)으로 기록
export const isRight = (q: ExamQuestion, a: ExamAnswer | undefined) => (q.kind ? a === 'r' : a === q.a);
export const normAns = (s: string) => s.replace(/[\s()[\]{}.,·'"`_-]/g, '').toLowerCase();

export const shuffle = <T,>(arr: T[]): T[] => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const modeLabel = (sections: Sections, mode: string, sec?: string, sets?: ExamSet[]) =>
  mode === 'exam' ? '모의고사'
    : mode === 'set' ? sets?.find(s => s.key === sec)?.name || '회차별 모의고사'
    : mode === 'wrong' ? '오답 다시 풀기'
    : mode === 'marked' ? '북마크 다시 풀기'
    : mode === 'recall' ? '응시 후기 복원 문제'
    : mode === 'pick' ? `고른 영역 연습: ${String(sec || '').split(',').map(k => sections[k]?.name).filter(Boolean).join(', ')}`
    : mode === 'unit' ? `단원별 문제집: ${sections[sec]?.name || ''}`
    : mode === 'cpp' ? `C++ 집중 문제집: ${sec === 'all' ? '전체' : CPP_GROUPS[sec]?.name || ''}`
    : `영역별 연습: ${sections[sec]?.name || ''}`;
