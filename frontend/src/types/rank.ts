import type { TierKey } from './account';

/** 순위 한 줄. me는 지금 보는 사람 */
export interface RankRow { rank: number; nickname: string; count: number; tier: TierKey; division?: number; me?: boolean }
/** 푼 문제 수 순위(GET /rank/solved) */
export interface RankBoard { top: RankRow[]; me?: RankRow | null; totalSolvers?: number; totalSolved?: number }
