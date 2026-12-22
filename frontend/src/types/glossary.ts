import type { InterviewQuestion } from './interview';

// 기술 용어집(서버 문서 study-glossary). 계산과 정리는 data/studyGlossary.ts가 맡는다
export interface GlossarySource { title: string; url: string }
/** 용어를 담을 때 보던 질문 */
export interface GlossaryRelated { id: string; question: string; topic?: string; path?: string }

/** 용어를 쓰는 칸의 값. origin: manual(직접 씀), reference(기본 설명), ai(초안), ai-checked(검토한 초안) */
export interface GlossaryForm {
  term: string;
  answer: string;
  origin: string;
  sources: GlossarySource[];
  related: GlossaryRelated | null;
}
export interface GlossaryTerm extends GlossaryForm {
  id: string;
  rating: string;
  streak: number;
  dueAt: number;
  addedAt: number;
  lastReviewedAt: number;
  /** 완전히 이해함으로 표시한 용어 */
  mastered?: boolean;
}

/** 화면이 나눠 쓰는 용어집 저장소. 바꾸는 함수는 저장했으면 true를 돌려준다 */
export interface GlossaryStore {
  status: string;
  rows: GlossaryTerm[];
  error: string;
  saving: boolean;
  reload: () => Promise<void>;
  open: (term?: string, item?: InterviewQuestion | null) => void;
  edit: (row: GlossaryTerm) => void;
  rate: (id: string, rating: string) => Promise<boolean>;
  complete: (id: string, mastered: boolean) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}
