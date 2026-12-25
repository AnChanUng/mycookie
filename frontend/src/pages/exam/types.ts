import type { ProgressData } from '../../types/account';
import type { ExamQuestion, Sections } from '../../types/question';

// 여러 폴더가 같이 쓰는 모양은 src/types에 두고 여기서 다시 내보낸다
export type { HistoryRow, Marks, ProgressData, Stats } from '../../types/account';
export type { ExamQuestion, ExamSection, Sections } from '../../types/question';
/** 고른 보기 번호. 직접 쓰는 문제는 'r'(맞음) / 'w'(틀림) */
export type ExamAnswer = number | 'r' | 'w';
export type Answers = Record<string, ExamAnswer>;

export type ExamSet = { key: string; name: string; sub?: string; kind?: string };
export type Coding = {
  name: string; desc: string; store: string; to: string; count: number; parts: { name: string; sub: string }[];
};
export type Back = { to: string; label: string };

/** 채점 결과 한 줄 */
export type ReviewItem = { q: ExamQuestion; a: ExamAnswer | undefined; ok: boolean };
export type ExamResult = {
  mode: string; sec?: string; score: number; total: number; secScore: Record<string, number>; secTotal: Record<string, number>; items: ReviewItem[];
};
/** 이어서 풀기로 저장하는 진행 상태 */
export type QuizState = {
  mode: string; sec?: string; ids: string[]; idx: number; answers: Answers;
  revealed: Record<string, boolean>; texts: Record<string, string>; peeked: Record<string, boolean>;
};
export type QuizInfo = Pick<QuizState, 'mode' | 'sec' | 'ids'>;
/** 문제집 화면의 단계: 처음 화면, 풀던 문제가 있을 때 묻기, 풀이, 결과, 오답, 북마크 */
export type ExamView = {
  name: string; mode?: string; sec?: string; ids?: string[]; resume?: Partial<QuizState>; result?: ExamResult; next?: ExamView;
};

/** 풀이 화면이 읽는 문제집. 회사별 문제은행과 주제별 통합이 같은 모양을 쓴다 */
export type ExamCompany = {
  key: string; name: string; abbr?: string; sections: Sections; questions: ExamQuestion[];
  extra?: ExamQuestion[]; recall?: { title: string; questions: ExamQuestion[] }; units?: { title: string; questions: ExamQuestion[] };
  sets?: ExamSet[]; setsDescription?: string; draw?: Record<string, number>; coding?: Coding;
  source?: { kind?: string }; references?: { url: string; title: string }[];
};

/** 풀이 기록과 저장 함수(useExamProgress가 주는 것) */
export type Progress = { data: ProgressData; save: (update: (prev: ProgressData) => ProgressData) => void };
