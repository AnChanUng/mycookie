import api from './api';

// 서버가 인스타그램에서 읽어 둔 릴스 목록(GET /reels). 홈의 Shorts 줄과 모아 보기(/shorts)가 같이 쓴다.
// 실패는 null이다. 동시에 그려진 곳끼리는 진행 중인 요청 하나만 나눠 쓰고,
// 끝나면 비워 홈에 다시 들어올 때마다 새로 묻는다(실패나 시간 초과가 굳어 버리지 않게)
// 서버가 읽어 둔 릴스 한 편
export interface LiveReel { url: string; publishedAt: string; views?: number }
let inFlight: Promise<LiveReel[] | null> | null = null;
export const fetchLive = (): Promise<LiveReel[] | null> => (inFlight ||= api.get('/reels', { timeout: 8000 })
  .then(({ data }) => data?.items || [])
  .catch((): null => null)
  .finally(() => { inFlight = null; }));
