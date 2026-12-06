// 홈 화면 "6시 면접 퀴즈" 띠에 흐르는 인스타그램 릴스 목록. 신입 백엔드 면접 퀴즈만 적는다.
// 항목마다
//   id: 영어 소문자 이름(화면 키)
//   no: 전체 연재 번호(번외는 null)
//   category: DB, Spring, 네트워크, 운영체제, AI 중 하나
//   categoryNo: 카테고리 안의 번호(없으면 null)
//   title: 카드에 보일 짧은 제목
//   cover: public/reels/ 아래 세로 썸네일(216x384 webp, 동영상은 넣지 않는다)
//   publishAt: 인스타그램 게시(예약) 시각, 한국 시간
//   url: 게시된 릴스 주소. 아직 모르면 비워 둔다
// 예약해 둔 편은 미리 적어 두면 된다. 게시 시각 전에는 화면에 나오지 않고, 시각이 되면 새로고침 없이 바로 띠에 뜬다.
// 시각이 지났는데 url이 비어 있으면 카드는 프로필 릴스 목록으로 연결된다. 게시 뒤 릴스 주소를 url에 채우면 그 릴스로 바로 간다
export const REELS_PROFILE = 'https://www.instagram.com/mycookie.dev/reels/';

export const INTERVIEW_REELS = [
  { id: 'quiz-01-synchronized', no: 1, category: 'Spring', categoryNo: null, title: 'synchronized 붙였는데 재고가 틀린다',
    cover: '/reels/quiz-01-synchronized.webp', publishAt: '2026-12-03T18:00:00+09:00', url: 'https://www.instagram.com/reel/Dgj6HmihvKP/' },
  { id: 'quiz-02-db-coupon', no: 2, category: 'DB', categoryNo: 1, title: '선착순 쿠폰 100장인데 130장이 나갔다',
    cover: '/reels/quiz-02-db-coupon.webp', publishAt: '2026-12-06T18:00:00+09:00', url: '' },
  { id: 'quiz-x-selectivity', no: null, category: 'DB', categoryNo: null, title: 'Y와 N뿐인 컬럼에 인덱스를 걸면',
    cover: '/reels/quiz-x-selectivity.webp', publishAt: '2026-12-06T21:00:00+09:00', url: '' },
  { id: 'quiz-03-spring-payorder', no: 3, category: 'Spring', categoryNo: 1, title: '결제는 됐는데 주문이 없다',
    cover: '/reels/quiz-03-spring-payorder.webp', publishAt: '2026-12-07T18:00:00+09:00', url: '' },
  { id: 'quiz-04-network-region', no: 4, category: '네트워크', categoryNo: 1, title: '특정 지역만 API가 안 된다',
    cover: '/reels/quiz-04-network-region.webp', publishAt: '2026-12-08T18:00:00+09:00', url: '' },
  { id: 'quiz-05-os-oom', no: 5, category: '운영체제', categoryNo: 1, title: '새벽 정산 배치가 에러 로그 없이 사라졌다',
    cover: '/reels/quiz-05-os-oom.webp', publishAt: '2026-12-09T18:00:00+09:00', url: '' },
  { id: 'quiz-06-ai-llm-timeout', no: 6, category: 'AI', categoryNo: 1, title: 'LLM이 느려지자 주문 조회까지 밀렸다',
    cover: '/reels/quiz-06-ai-llm-timeout.webp', publishAt: '2026-12-10T18:00:00+09:00', url: '' },
];

/** 아직 게시 전인 편 중 가장 이른 게시 시각(ms). 없으면 null */
export function nextReelAt(now = Date.now()) {
  const times = INTERVIEW_REELS.filter(r => !r.url).map(r => Date.parse(r.publishAt)).filter(t => t > now);
  return times.length ? Math.min(...times) : null;
}

/** 카드 위 작은 머리글: "6시 면접 퀴즈 2편, DB 1편" */
export function reelLabel(reel) {
  const head = reel.no ? `면접 퀴즈 ${reel.no}편` : '면접 퀴즈 번외';
  return reel.categoryNo ? `${head}, ${reel.category} ${reel.categoryNo}편` : `${head}, ${reel.category}`;
}

/** 지금 보여 줄 릴스: 게시 시각이 지난 것만, 최신 편이 앞에 오게 */
export function publishedReels(now = Date.now()) {
  return INTERVIEW_REELS
    .filter(r => r.url || Date.parse(r.publishAt) <= now)
    .sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt));
}
