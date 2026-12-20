// 홈 화면 Shorts 줄의 인스타그램 릴스 목록. 신입 백엔드 면접 퀴즈만 적는다(자세한 흐름은 docs/shorts.md).
// 항목마다
//   id: 영어 소문자 이름(화면 키)
//   no: 전체 연재 번호(번외는 null)
//   category: 요일마다 정한 분야(월 DB, 화 Spring, 수 네트워크, 목 OS와 Java, 금 보안, 토 분산 시스템, 일 장애 대응). 12/7까지 편은 예전 이름 그대로
//   categoryNo: 카테고리 안의 번호(없으면 null)
//   title: 카드에 보일 짧은 제목
//   cover: public/reels/ 아래 세로 썸네일(216x384 webp, 동영상은 넣지 않는다)
//   publishAt: 인스타그램 게시(예약) 시각, 한국 시간
//   url: 게시된 릴스 주소. 비워 두면 서버가 인스타그램에서 읽은 같은 시각 무렵의 릴스 주소로 화면이 채운다
//   practice: 이 편과 이어지는 사이트 문제를 찾는 검색어(지금은 화면에 쓰지 않는다)
// 조회수는 서버가 인스타그램에서 한 시간마다 받아 /reels로 주고, 받은 편만 영상 아래에 "조회수 1.2천회"처럼 작게 보인다
// 예약해 둔 편은 미리 적어 두면 된다. 게시 시각 전에는 화면에 나오지 않고, 시각이 되면 새로고침 없이 바로 띠에 뜬다.
// 화면에는 서버가 인스타그램에서 지금 읽어 온 편만 재생기로 뜬다. 인스타그램에서 지우거나 보관(숨김)한 편은 주소를 적어 두었어도 보이지 않는다
export const REELS_PROFILE = 'https://www.instagram.com/mycookie.dev/reels/';

export const INTERVIEW_REELS = [
  { id: 'quiz-01-synchronized', no: 1, category: 'Spring', categoryNo: null, title: 'synchronized 붙였는데 재고가 틀린다',
    cover: '/reels/quiz-01-synchronized.webp', publishAt: '2026-12-03T18:00:00+09:00', url: 'https://www.instagram.com/reel/Dgj6HmihvKP/', practice: 'synchronized' },
  { id: 'quiz-02-db-coupon', no: 2, category: 'DB', categoryNo: 1, title: '선착순 쿠폰 100장인데 130장이 나갔다',
    cover: '/reels/quiz-02-db-coupon.webp', publishAt: '2026-12-06T21:05:00+09:00', url: 'https://www.instagram.com/reel/Dgm28oQh35l/', practice: '갱신 손실' },
  { id: 'quiz-03-spring-payorder', no: 3, category: 'Spring', categoryNo: 1, title: '결제는 됐는데 주문이 없다',
    cover: '/reels/quiz-03-spring-payorder.webp', publishAt: '2026-12-07T18:00:00+09:00', url: '', practice: '트랜잭션 전파' },
  { id: 'quiz-04-spring-nplus1', no: 4, category: 'Spring', categoryNo: 2, title: '쿼리 1번이 101번 나간다?',
    cover: '/reels/quiz-04-spring-nplus1.webp', publishAt: '2026-12-08T18:00:00+09:00', url: 'https://www.instagram.com/reel/DgrodxGhWVx/', practice: 'N+1' },
  { id: 'quiz-05-network-region', no: 5, category: '네트워크', categoryNo: 1, title: '특정 지역만 API가 안 된다?',
    cover: '/reels/quiz-05-network-region.webp', publishAt: '2026-12-09T18:00:00+09:00', url: '', practice: 'dns 캐시' },
  { id: 'quiz-06-os-oom', no: 6, category: 'OS와 Java', categoryNo: 1, title: '에러 로그 없이 사라졌다?',
    cover: '/reels/quiz-06-os-oom.webp', publishAt: '2026-12-10T18:00:00+09:00', url: '', practice: '가상 메모리' },
  { id: 'quiz-07-security-password', no: 7, category: '보안', categoryNo: 1, title: '회원 DB가 유출됐다 비밀번호는?',
    cover: '/reels/quiz-07-security-password.webp', publishAt: '2026-12-11T18:00:00+09:00', url: '', practice: 'bcrypt' },
  { id: 'quiz-08-dist-idempotency', no: 8, category: '분산 시스템', categoryNo: 1, title: '한 번 눌렀는데 결제가 두 번?',
    cover: '/reels/quiz-08-dist-idempotency.webp', publishAt: '2026-12-12T18:00:00+09:00', url: '', practice: '멱등' },
  { id: 'quiz-09-ops-llm-timeout', no: 9, category: '장애 대응', categoryNo: 1, title: 'LLM이 느려지자 주문까지?',
    cover: '/reels/quiz-09-ops-llm-timeout.webp', publishAt: '2026-12-13T18:00:00+09:00', url: '', practice: '서킷' },
  { id: 'quiz-10-db-deadlock', no: 10, category: 'DB', categoryNo: 2, title: '트랜잭션 둘이 서로를 기다린다?',
    cover: '/reels/quiz-10-db-deadlock.webp', publishAt: '2026-12-14T18:00:00+09:00', url: '', practice: '교착상태' },
  { id: 'quiz-11-spring-rollback', no: 11, category: 'Spring', categoryNo: 3, title: '예외가 났는데 롤백이 안 됐다?',
    cover: '/reels/quiz-11-spring-rollback.webp', publishAt: '2026-12-15T18:00:00+09:00', url: '', practice: 'checked 예외' },
  { id: 'quiz-12-network-sse', no: 12, category: '네트워크', categoryNo: 2, title: '알림 기능 SSE야? WebSocket이야?',
    cover: '/reels/quiz-12-network-sse.webp', publishAt: '2026-12-16T18:00:00+09:00', url: '', practice: 'sse' },
  { id: 'quiz-13-os-threads', no: 13, category: 'OS와 Java', categoryNo: 2, title: '스레드 늘렸는데 더 느려졌다?',
    cover: '/reels/quiz-13-os-threads.webp', publishAt: '2026-12-17T18:00:00+09:00', url: '', practice: '컨텍스트 스위칭' },
  { id: 'quiz-14-security-token-storage', no: 14, category: '보안', categoryNo: 2, title: '로그인 토큰 어디에 저장해요?',
    cover: '/reels/quiz-14-security-token-storage.webp', publishAt: '2026-12-18T18:00:00+09:00', url: '', practice: 'httponly' },
  { id: 'quiz-15-dist-kafka-order', no: 15, category: '분산 시스템', categoryNo: 2, title: '주문 취소가 주문보다 먼저 왔다?',
    cover: '/reels/quiz-15-dist-kafka-order.webp', publishAt: '2026-12-19T18:00:00+09:00', url: '', practice: 'kafka' },
  { id: 'quiz-16-ops-cache-stampede', no: 16, category: '장애 대응', categoryNo: 2, title: '캐시가 만료되자 DB가 멈췄다?',
    cover: '/reels/quiz-16-ops-cache-stampede.webp', publishAt: '2026-12-20T18:00:00+09:00', url: '', practice: '캐시' },
  { id: 'quiz-17-db-index-unused', no: 17, category: 'DB', categoryNo: 3, title: '인덱스 걸었는데 안 탄다?',
    cover: '/reels/quiz-17-db-index-unused.webp', publishAt: '2026-12-21T18:00:00+09:00', url: '', practice: '인덱스를' },
  { id: 'quiz-18-spring-self-invocation', no: 18, category: 'Spring', categoryNo: 4, title: '@Transactional 붙였는데 안 먹힌다?',
    cover: '/reels/quiz-18-spring-self-invocation.webp', publishAt: '2026-12-22T18:00:00+09:00', url: '', practice: '트랜잭션 전파' },
  { id: 'quiz-19-network-502', no: 19, category: '네트워크', categoryNo: 3, title: '서버는 멀쩡한데 가끔 502가?',
    cover: '/reels/quiz-19-network-502.webp', publishAt: '2026-12-23T18:00:00+09:00', url: '', practice: '로드 밸런서' },
  { id: 'quiz-20-java-equals', no: 20, category: 'OS와 Java', categoryNo: 3, title: 'Set에 넣었는데 중복이 생겼다?',
    cover: '/reels/quiz-20-java-equals.webp', publishAt: '2026-12-24T18:00:00+09:00', url: '', practice: 'equals' },
  { id: 'quiz-21-security-jwt-logout', no: 21, category: '보안', categoryNo: 3, title: '로그아웃했는데 토큰이 아직 된다?',
    cover: '/reels/quiz-21-security-jwt-logout.webp', publishAt: '2026-12-25T18:00:00+09:00', url: '', practice: 'jwt' },
  { id: 'quiz-22-dist-lock-ttl', no: 22, category: '분산 시스템', categoryNo: 3, title: '락을 잡았는데 두 번 실행?',
    cover: '/reels/quiz-22-dist-lock-ttl.webp', publishAt: '2026-12-26T18:00:00+09:00', url: '', practice: '락 만료' },
  { id: 'quiz-23-ops-deploy-errors', no: 23, category: '장애 대응', categoryNo: 3, title: '배포하자마자 에러가 쏟아진다?',
    cover: '/reels/quiz-23-ops-deploy-errors.webp', publishAt: '2026-12-27T18:00:00+09:00', url: '', practice: '롤백' },
  { id: 'quiz-24-db-offset-paging', no: 24, category: 'DB', categoryNo: 4, title: '뒤 페이지로 갈수록 느려진다?',
    cover: '/reels/quiz-24-db-offset-paging.webp', publishAt: '2026-12-28T18:00:00+09:00', url: '', practice: 'offset' },
  { id: 'quiz-25-spring-lazy-init', no: 25, category: 'Spring', categoryNo: 5, title: '응답 만들다 갑자기 예외가?',
    cover: '/reels/quiz-25-spring-lazy-init.webp', publishAt: '2026-12-29T18:00:00+09:00', url: '', practice: '지연 로딩' },
  { id: 'quiz-26-network-cors', no: 26, category: '네트워크', categoryNo: 4, title: '포스트맨은 되는데 브라우저만 막혔다?',
    cover: '/reels/quiz-26-network-cors.webp', publishAt: '2026-12-30T18:00:00+09:00', url: '', practice: 'cors' },
  { id: 'quiz-27-os-disk-full', no: 27, category: 'OS와 Java', categoryNo: 4, title: '잘 돌던 서버가 갑자기 멈췄다?',
    cover: '/reels/quiz-27-os-disk-full.webp', publishAt: '2026-12-31T18:00:00+09:00', url: '', practice: '로그' },
];

const codeOf = url => /instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/.exec(url || '')?.[1] || null;
// 서버가 읽은 게시 시각과 미리 적어 둔 예약 시각이 이만큼 안에 있으면 같은 편으로 본다(예약 시각보다 조금 늦게 올라가도 맞춘다)
const SAME_POST_MS = 6 * 3600_000;
// 서버(GET /reels)가 한 번에 주는 편 수. 이만큼 꽉 차서 오면 더 오래된 편은 서버 목록에 없을 수 있다
const SERVER_LIMIT = 30;

/** 서버가 인스타그램에서 읽어 온 릴스(items: { url, publishedAt })를 저장소 목록과 합친다.
 *  - 주소가 같은 편은 저장소의 제목과 썸네일을 그대로 쓴다
 *  - 주소를 아직 안 적은 예약 편은 게시 시각이 가까운 릴스 주소를 채운다
 *  - 저장소에 없는 새 릴스는 재생기만 보이는 카드로 더한다
 *  - 저장소에 주소를 적어 둔 편인데 서버 목록에 없으면 인스타그램에서 지운 편으로 보고 주소를 비운다
 *    (지운 릴스를 재생기로 띄우면 "삭제된 게시물" 안내가 보인다). 서버는 최신 30편만 주므로, 그보다 오래된 편은 그대로 둔다
 *  서버가 꺼져 있거나 실패하면 items가 비어 저장소 목록 그대로다 */
// 저장소 목록의 한 편. 서버에서 새로 온 편은 연습 링크가 없고, 조회수는 서버가 준 편에만 붙는다
export type Reel = Omit<(typeof INTERVIEW_REELS)[number], 'practice'> & { practice?: string; views?: number };

export function mergeReels(items = [], list: Reel[] = INTERVIEW_REELS): Reel[] {
  const merged: Reel[] = list.map(r => ({ ...r }));
  const live = items.filter(it => codeOf(it?.url) && Number.isFinite(Date.parse(it.publishedAt)));
  if (live.length) {
    const codes = new Set(live.map(it => codeOf(it.url)));
    const oldest = live.length >= SERVER_LIMIT ? Math.min(...live.map(it => Date.parse(it.publishedAt))) : -Infinity;
    for (const r of merged) if (r.url && !codes.has(codeOf(r.url)) && Date.parse(r.publishAt) >= oldest - SAME_POST_MS) r.url = '';
  }
  const known = new Set(merged.map(r => codeOf(r.url)).filter(Boolean));
  const fresh = items
    .filter(it => codeOf(it?.url) && Number.isFinite(Date.parse(it.publishedAt)) && !known.has(codeOf(it.url)))
    .sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
  for (const it of fresh) {
    const t = Date.parse(it.publishedAt);
    const slot = merged
      .filter(r => !r.url && Math.abs(Date.parse(r.publishAt) - t) <= SAME_POST_MS)
      .sort((a, b) => Math.abs(Date.parse(a.publishAt) - t) - Math.abs(Date.parse(b.publishAt) - t))[0];
    if (slot) slot.url = it.url;
    else merged.push({ id: `ig-${codeOf(it.url)}`, no: null, category: null, categoryNo: null, title: '', cover: null, publishAt: it.publishedAt, url: it.url });
  }
  // 서버가 인스타그램에서 받아 둔 조회수를 같은 주소의 편에 붙인다
  const views = new Map(items.filter(it => codeOf(it?.url) && Number.isFinite(it.views)).map(it => [codeOf(it.url), it.views]));
  for (const r of merged) if (views.has(codeOf(r.url))) r.views = views.get(codeOf(r.url));
  return merged;
}

/** 사이트 안에서 재생할 인스타그램 공식 재생기 주소. 릴스 주소가 없거나 모양이 다르면 null
 *  영상 파일을 저장소에 따로 두지 않고 인스타그램 재생기로 튼다(재생이 인스타그램 쪽에서 일어난다) */
export function reelEmbedUrl(reel) {
  const m = /^https:\/\/www\.instagram\.com\/(reel|p)\/([A-Za-z0-9_-]+)\/?/.exec(reel?.url || '');
  return m ? `https://www.instagram.com/${m[1]}/${m[2]}/embed/` : null;
}

// 인스타그램 재생기 높이: 재생기가 부모 창에 보내는 높이 알림({type: 'MEASURE', details: {height}})을 읽고,
// 알림 전에는 카드 너비로 어림한다(머리 줄 + 4:5 영상 + 아이콘·좋아요·댓글 줄)
export const EMBED_ORIGIN = 'https://www.instagram.com';
export const estimateEmbedHeight = width => Math.round(width * 1.25 + 230);
export function embedHeightFrom(data) {
  let message = data;
  if (typeof message === 'string') {
    try { message = JSON.parse(message); } catch { return null; }
  }
  const height = Number(message?.type === 'MEASURE' ? message.details?.height : NaN);
  return Number.isFinite(height) && height >= 200 && height <= 3000 ? Math.ceil(height) : null;
}

/** 서버가 인스타그램에서 지금 읽어 온 목록(items)에 주소가 있는 편만 남긴다.
 *  인스타그램에서 지우거나 보관(숨김)한 편은 그래프 API가 돌려주지 않아 서버 목록에서 빠지므로, 저장소에 주소가 적혀 있어도 뺀다 */
export function onInstagram(list: Reel[], items = []): Reel[] {
  const codes = new Set(items.map(it => codeOf(it?.url)).filter(Boolean));
  return list.filter(r => codes.has(codeOf(r.url)));
}

/** 아직 게시 전인 편 중 가장 이른 게시 시각(ms). 없으면 null */
export function nextReelAt(now = Date.now(), list: Reel[] = INTERVIEW_REELS) {
  const times = list.filter(r => !r.url).map(r => Date.parse(r.publishAt)).filter(t => t > now);
  return times.length ? Math.min(...times) : null;
}

/** 카드 위 작은 머리글: "6시 면접 퀴즈 2편, DB 1편" */
export function reelLabel(reel) {
  const head = reel.no ? `면접 퀴즈 ${reel.no}편` : '면접 퀴즈 번외';
  return reel.categoryNo ? `${head}, ${reel.category} ${reel.categoryNo}편` : `${head}, ${reel.category}`;
}

/** 조회수 표시: 812회, 1.2천회, 3.4만회. 숫자가 아니면 null */
export function viewLabel(n) {
  // 막 올라와 아직 0회인 편은 숫자를 숨긴다
  if (!Number.isFinite(n) || n <= 0) return null;
  const short = (v, unit) => `${(Math.floor(v * 10) / 10).toLocaleString('ko-KR')}${unit}`;
  if (n >= 1e8) return `조회수 ${short(n / 1e8, '억')}회`;
  if (n >= 1e4) return `조회수 ${short(n / 1e4, '만')}회`;
  if (n >= 1e3) return `조회수 ${short(n / 1e3, '천')}회`;
  return `조회수 ${n}회`;
}

/** 지금 보여 줄 릴스: 게시 시각이 지난 것만, 최신 편이 앞에 오게.
 *  needUrl이면 주소가 아직 없는 편은 뺀다. 게시 시각이 막 지났어도 서버가 인스타그램 주소를 받기 전(최대 10분)에는
 *  썸네일 카드 하나만 재생기들 사이에 섞여 보이지 않게, 주소가 생긴 뒤에 나타난다 */
export function publishedReels(now = Date.now(), list: Reel[] = INTERVIEW_REELS, { needUrl = false } = {}) {
  return list
    .filter(r => r.url || (!needUrl && Date.parse(r.publishAt) <= now))
    .sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt));
}

/** Shorts 모아 보기(/shorts)의 정렬: new 최신순, views 조회수순(조회수를 모르는 편은 뒤로, 같으면 최신순), old 1편부터 */
export const REEL_SORTS = [{ key: 'new', label: '최신순' }, { key: 'views', label: '조회수순' }, { key: 'old', label: '1편부터' }];
export function sortReels(list: Reel[], sort = 'new'): Reel[] {
  const time = (r: Reel) => Date.parse(r.publishAt);
  const views = (r: Reel) => (Number.isFinite(r.views) ? r.views : -1);
  const sorted = [...list];
  if (sort === 'views') return sorted.sort((a, b) => views(b) - views(a) || time(b) - time(a));
  if (sort === 'old') return sorted.sort((a, b) => time(a) - time(b));
  return sorted.sort((a, b) => time(b) - time(a));
}

/** 조회수 합계(모르는 편은 0으로 친다) */
export const totalViews = (list: Reel[]) => list.reduce((sum, r) => sum + (Number.isFinite(r.views) ? r.views : 0), 0);
