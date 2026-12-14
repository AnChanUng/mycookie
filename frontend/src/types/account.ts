// 로그인한 계정. 이 기기(localStorage)에 기억한다
export interface Account {
  id?: number | string;
  nickname: string;
  token: string;
}

// 문제 하나의 풀이 통계: 맞은 횟수(c), 틀린 횟수(w), 마지막 결과(last), 마지막으로 푼 시각(at)
export interface QuestionStat {
  c?: number;
  w?: number;
  last?: string;
  at?: number;
  [key: string]: unknown;
}

// 문제집 하나의 풀이 기록. 서버에는 글자로 바꿔 저장한다
export interface ProgressRecord {
  stats?: Record<string, QuestionStat>;
  marks?: Record<string, unknown>;
  history?: unknown[];
  updatedAt?: number;
  [key: string]: unknown;
}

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
