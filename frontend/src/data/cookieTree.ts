// 한국 시간 기준. 새해에는 마지막 두 문항이 동시에 공개된다.
const releases = [
  '2026-12-27T22:00:00+09:00',
  '2026-12-28T18:00:00+09:00',
  '2026-12-29T18:00:00+09:00',
  '2026-12-30T18:00:00+09:00',
  '2026-12-31T18:00:00+09:00',
  '2027-01-01T00:00:00+09:00',
  '2027-01-01T00:00:00+09:00',
];
export const cookieTime = (day: number) => Date.parse(releases[day - 1]);
export const TREE_NOTICE_END = Date.parse('2027-01-02T00:00:00+09:00');
export const treeOnHome = (time: number) => time < TREE_NOTICE_END;

export function cookieDate(day: number, withTime = false) {
  const iso = releases[day - 1];
  const date = Number(iso.slice(5, 7)) + '월 ' + Number(iso.slice(8, 10)) + '일';
  const hour = Number(iso.slice(11, 13));
  const time = hour === 0 ? '자정' : '오후 ' + (hour - 12) + '시';
  return withTime ? date + ' ' + time : date;
}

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
  return releases.filter(iso => Date.parse(iso) <= time).length;
}
