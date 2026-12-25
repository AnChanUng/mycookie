// 로그인한 계정. 이 기기(localStorage)에 기억한다
export interface Account {
  id?: number | string;
  nickname: string;
  token: string;
}

// 문제 하나의 풀이 통계: 맞은 횟수(c), 틀린 횟수(w), 처음 결과(first), 마지막 결과(last), 마지막으로 푼 시각(at)
export interface QuestionStat {
  c?: number;
  w?: number;
  first?: string;
  last?: string;
  at?: number;
  // 학습 메일 문제는 본문이 서버에 있어 화면에 보일 주제와 제목을 같이 적는다
  theme?: string;
  title?: string;
  [key: string]: unknown;
}

export type Stats = Record<string, QuestionStat>;
// 북마크. 해제한 것도 시각(at)과 함께 남긴다
export type Marks = Record<string, { on?: boolean; at?: number }>;

// 끝까지 푼 기록 한 줄. asked는 total이 그때 출제한 문제 수라는 표시(예전 기록에는 없다)
export interface HistoryRow { at: number; mode: string; sec?: string; score: number; total: number; asked?: boolean; sections?: Record<string, number> }

// 문제집 하나의 풀이 기록. 서버에는 글자로 바꿔 저장한다
export interface ProgressRecord {
  stats?: Stats;
  marks?: Marks;
  history?: HistoryRow[];
  updatedAt?: number;
  [key: string]: unknown;
}

// 문제집 화면이 쓰는 기록. 비어 있어도 칸은 모두 있다
export interface ProgressData extends ProgressRecord { stats: Stats; marks: Marks; history: HistoryRow[] }

export type TierKey = 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND' | 'RUBY';

// 등급 정보(GET /membership). 화면이 읽는 칸만 적고 나머지는 그대로 둔다
export interface Membership {
  tier: TierKey;
  solvedCount: number;
  currentThreshold?: number | null;
  nextThreshold?: number | null;
  tierName?: string;
  division?: number;
  nickname?: string;
  remaining?: number;
  nextTier?: TierKey;
  nextTierName?: string;
  [key: string]: unknown;
}

// 내 프로필(GET /me/profile)
export interface Profile {
  avatar: string | null;
  bio: string | null;
  goal: string | null;
  interests: string[];
  theme: string | null;
  frame: string | null;
  owned: string[];
  [key: string]: unknown;
}

// 다른 사람에게 보이는 모양(대표 아이콘, 테두리)
export interface PublicLook {
  avatar?: string | null;
  frame?: string | null;
  [key: string]: unknown;
}

export type RoleName = 'ADMIN' | 'OWNER' | 'TEAM';
