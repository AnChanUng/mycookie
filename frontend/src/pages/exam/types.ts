import type { QuestionStat } from '../../types/account';

/** 문제 하나. kind가 있으면 단답형(short)·서술형(essay)이고, 없으면 보기(o)에서 고르는 문제다 */
export type ExamQuestion = {
  id: string; sec: string; topic?: string; q: string; e?: string;
  ctx?: string; code?: string; link?: string; set?: string; grp?: string;
  o?: string[]; a?: number;
  kind?: string; ans?: string; pts?: string[]; acc?: string[]; strict?: boolean;
};
/** 고른 보기 번호. 직접 쓰는 문제는 'r'(맞음) / 'w'(틀림) */
export type ExamAnswer = number | 'r' | 'w';
export type Answers = Record<string, ExamAnswer>;
export type Stats = Record<string, QuestionStat>;
export type Marks = Record<string, { on?: boolean; at?: number }>;

/** 문제집의 출제 영역(company.sections의 값) */
export type ExamSection = { name: string; short?: string; sub?: string; extra?: boolean; unit?: boolean };
export type Sections = Record<string, ExamSection>;
export type ExamSet = { key: string; name: string; sub?: string; kind?: string };
export type Coding = {
  name: string; desc: string; store: string; to: string; count: number; parts: { name: string; sub: string }[];
};
export type Back = { to: string; label: string };

/** 채점 결과 한 줄 */
export type ReviewItem = { q: ExamQuestion; a: ExamAnswer | undefined; ok: boolean };
export type ExamResult = {
  mode: string; sec?: string; score: number; total: number; secScore: Record<string, number>; items: ReviewItem[];
};
/** 이어서 풀기로 저장하는 진행 상태 */
export type QuizState = {
  mode: string; sec?: string; ids: string[]; idx: number; answers: Answers;
  revealed: Record<string, boolean>; texts: Record<string, string>; peeked: Record<string, boolean>;
};
export type QuizInfo = Pick<QuizState, 'mode' | 'sec' | 'ids'>;
/** 문제집 화면의 단계: 처음 화면, 풀이, 결과, 오답, 북마크 */
export type ExamView = {
  name: string; mode?: string; sec?: string; ids?: string[]; resume?: Partial<QuizState>; result?: ExamResult;
};

/** 풀이 화면이 읽는 문제집. 회사별 문제은행, 주제별 통합, 비공개 문제집이 같은 모양을 쓴다 */
export type ExamCompany = {
  key: string; name: string; abbr?: string; sections: Sections; questions: ExamQuestion[];
  extra?: ExamQuestion[]; recall?: { title: string; questions: ExamQuestion[] }; units?: { title: string; questions: ExamQuestion[] };
  sets?: ExamSet[]; setsDescription?: string; draw?: Record<string, number>; coding?: Coding;
  source?: { kind?: string }; references?: { url: string; title: string }[];
};
export type HistoryRow = { at: number; mode: string; sec?: string; score: number; total: number; sections?: Record<string, number> };
export type ProgressData = { stats: Stats; history: HistoryRow[]; marks: Marks };
/** 풀이 기록과 저장 함수(useExamProgress가 주는 것) */
export type Progress = { data: ProgressData; save: (update: (prev: ProgressData) => ProgressData) => void };
