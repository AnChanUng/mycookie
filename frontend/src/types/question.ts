// 문제은행이 쓰는 모양. 문제 자료(src/data)는 이 모양을 따르고, 문제집 화면과 풀이 기록이 같이 쓴다

/** 문제 하나. kind가 있으면 단답형(short)·서술형(essay)이고, 없으면 보기(o)에서 고르는 문제다 */
export interface ExamQuestion {
  id: string;
  sec: string;
  topic?: string;
  q: string;
  e?: string;
  ctx?: string;
  code?: string;
  link?: string;
  note?: string;
  set?: string;
  grp?: string;
  o?: string[];
  a?: number;
  kind?: string;
  ans?: string;
  pts?: string[];
  acc?: string[];
  strict?: boolean;
  /** 통합 문제집 문항의 원래 주제. topic에는 출처가 붙는다 */
  base?: string;
  explanation?: string;
}

/** 문제집의 출제 영역(sections의 값) */
export interface ExamSection { name: string; short?: string; sub?: string; count?: number; extra?: boolean; unit?: boolean }
export type Sections = Record<string, ExamSection>;

/** 풀이 기록을 남기는 문제은행. 화면이 공통으로 읽는 칸만 적는다 */
export interface QuestionBank {
  key: string;
  name: string;
  slug?: string;
  category?: string;
  sections?: Sections;
  questions: ExamQuestion[];
  extra?: ExamQuestion[];
  recall?: { title: string; questions: ExamQuestion[] };
  units?: { title: string; questions: ExamQuestion[] };
}

/** 문항의 풍부한 해설. wrong은 보기 번호(0부터)별로 틀린 이유 */
export interface QuestionDetail { wrong?: Record<string, string>; fix?: string; tips?: string[] }

/** 계산 문제 해설 그림의 재료(Simulator). 문제를 만들 때 함께 계산해 둔다 */
export interface GanttSim {
  type: 'gantt';
  names: string[];
  segs: { p: number; s: number; e: number }[];
  procs: { arrival: number; burst: number }[];
}
export interface FramesSim {
  type: 'frames';
  frames: number;
  steps: { page: number; frames: number[]; fault: boolean; out: number | null }[];
}
export interface DiskSim { type: 'disk'; path: number[]; max: number }
export type QuestionSim = GanttSim | FramesSim | DiskSim;
