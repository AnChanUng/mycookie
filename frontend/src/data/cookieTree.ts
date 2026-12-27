// 첫날부터 매일 한국 시간 오후 6시. 모든 날짜가 지난 뒤에도 다시 볼 수 있다.
export const FIRST_COOKIE = Date.parse('2027-01-01T18:00:00+09:00');
const DAY = 86_400_000;
export const cookieTime = (day: number) => FIRST_COOKIE + (day - 1) * DAY;
export const treeOnHome = (time: number) => time >= Date.parse('2027-01-01T00:00:00+09:00')
  && time < Date.parse('2027-01-08T00:00:00+09:00');

// 백엔드 면접 총정리의 공개 질문 ID와 트리 그림 안의 위치(%)
export const PREVIEW_ID = 'ksundong-346ea3e9bb00d9fe';
export const COOKIES = [
  { id: 'index', ornament: '빨간 양말', x: 36, y: 68 },
  { id: 'ksundong-be46163d47fdfa2a', ornament: '눈꽃', x: 60, y: 68 },
  { id: 'hashmap', ornament: '하트', x: 30, y: 52 },
  { id: 'transactional', ornament: '금빛 종', x: 55, y: 52 },
  { id: 'ksundong-e8bca31828eaec50', ornament: '눈사람', x: 40, y: 36.5 },
  { id: 'ksundong-1dc2dcb85f789053', ornament: '지팡이 사탕', x: 57, y: 36.5 },
  { id: 'ksundong-c39fab864640fe5a', ornament: '진저브레드 맨', x: 50, y: 21.5 },
];

export function nextCookie(count: number, collected: number) {
  return collected === COOKIES.length ? 1 : Math.min(count, collected + 1);
}

export function openCount(time: number) {
  return Math.max(0, Math.min(COOKIES.length, Math.floor((time - FIRST_COOKIE) / DAY) + 1));
}
