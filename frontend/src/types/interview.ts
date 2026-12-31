import type { CoreMap } from '../answerCore';

// 소유자 전용 면접 화면(면접 준비, 기업별 면접)이 같이 쓰는 모양. 카드는 data/interviewHub.ts가 만든다

/** 질문 하나(대표 질문, 꼬리질문이 같은 모양). format: markdown, original(직접 쓴 원문), lines(줄마다 한 문단) */
export interface InterviewQuestion {
  id: string;
  question: string;
  answer?: string;
  /** 단계별 보기에서 대표로 올라온 질문의 원래 번호 */
  answerId?: string;
  depth?: number;
  format?: string;
  note?: string;
  intent?: string;
  points?: string[];
  cores?: CoreMap[string];
  topic?: string;
  /** 연결 질문의 주소(용어집에 담을 때 쓴다) */
  path?: string;
}

/** 카드 하나 = 대표 질문 하나와 꼬리질문 여러 개 */
export interface InterviewCard extends InterviewQuestion {
  category?: string;
  followups: InterviewQuestion[];
  source?: string;
  sourceLabel?: string;
  /** 실제로 한 일(질문 아래에 늘 보인다) */
  did?: string;
  answerLabel?: string;
  parent?: string;
  added?: boolean;
  /** 지울 수 없는 질문 */
  fixed?: boolean;
}

/** 하나씩 보기의 한 장. 꼬리질문 장에는 followups가 없다 */
export type FocusItem = Omit<InterviewCard, 'followups'> & { followups?: InterviewQuestion[]; cardId?: string; followupIndex?: number };

/** 서버 문서에 저장하는 질문 편집 한 줄(수정, 삭제, 직접 추가) */
export interface QuestionEdit {
  id: string;
  question?: string;
  answer?: string;
  deleted?: boolean;
  added?: boolean;
  stage?: number;
  category?: string;
  hub?: string;
  parentId?: string;
}

/** 카드의 수정, 삭제 단추가 쓰는 편집 저장소 */
export interface QuestionEdits {
  rows: QuestionEdit[];
  save: (row: QuestionEdit) => boolean | Promise<boolean>;
  saving?: boolean;
  error?: string;
  /** 수정만 하고 삭제 단추는 두지 않는다 */
  editOnly?: boolean;
  /** 꼬리질문도 고칠 수 있다 */
  followups?: boolean;
  followupDelete?: boolean;
  canEdit?: (item: FocusItem | InterviewQuestion) => boolean;
}

export interface QuestionDraft { question: string; answer?: string }
