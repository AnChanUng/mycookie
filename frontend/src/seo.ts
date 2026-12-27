import { useEffect } from 'react';
// 검색 엔진(구글, 네이버, 다음)과 링크 미리보기에 쓰는 화면별 제목과 설명.
// 공개 화면만 적는다. 새 공개 화면을 만들면 여기에 추가하고 npm run seo:sitemap으로 public/sitemap.xml을 다시 만든다
// 권한으로 막는 화면(RoleGate)은 여기에 넣지 않는다. RoleGate가 noindex를 붙인다
export const SITE_NAME = '마이쿠키';
export const SITE_URL = 'https://mycookie.dev';
export const DEFAULT = {
  title: '마이쿠키 - 개발자 올인원 학습 플랫폼',
  description: '마이쿠키(mycookie)는 개발자 올인원 학습 플랫폼입니다. 컴퓨터공학(컴공) 전공 공부부터 웹개발 공부, 백엔드 공부, CS 기술면접, 코딩테스트까지 무료로 공부하세요. 운영체제, 네트워크, 데이터베이스, 자료구조, Java, Spring을 문제와 모범답안으로 익히세요.',
  // 서비스 이름(지금 이름, 영문, 예전 이름)을 앞에 둔다. 이름으로 찾는 사람이 닿게 하려는 것이다
  keywords: '마이쿠키, mycookie, 나의쿠키, 컴퓨터공학 공부, 컴공 전공 공부, 개발자 올인원 학습 플랫폼, 전공 공부 사이트, 웹개발 공부, 백엔드 공부, 백엔드 개발자, CS 공부, 기술면접, 개발자 면접 질문, 운영체제, 네트워크, 데이터베이스, 자료구조, 알고리즘, Java, Spring, 코딩테스트, 전공필기, 개발자 취업',
};
export const PAGES = [
  ['/intro', '서비스 소개: 개발자 올인원 학습 플랫폼', '마이쿠키는 무료로 쓰는 개발자 올인원 학습 플랫폼입니다. 오늘의 CS, 전공노트, 실시간 대결, 실전 문제집을 소개합니다.'],
  ['/cs', '컴퓨터공학 전공 공부, CS 기술면접', '컴공 전공 공부를 매일 조금씩. 오늘의 CS 5문제와 운영체제, 네트워크, 데이터베이스, 자료구조 기술면접 질문으로 CS를 공부하세요.'],
  ['/notes', '전공노트: 컴퓨터공학, 백엔드 면접 정리', '운영체제, 네트워크, 데이터베이스, 자료구조, Java, Spring, JPA, 디자인 패턴까지 컴퓨터공학과 백엔드 공부 핵심 개념을 면접 답변으로 정리한 전공노트.'],
  ['/web-essentials', '웹개발, 백엔드 공부: 웹 필수지식 56문답', 'HTTP, REST, 쿠키와 세션, JWT, 트랜잭션, 인덱스, Spring까지 백엔드 개발자 면접에 나오는 웹 필수지식 57문답과 모범답안.'],
  ['/cookie-tree', '2027 신입 백엔드 면접 쿠키 트리', '1월 1일부터 7일까지 매일 오후 6시, 쿠키를 열고 신입 백엔드 면접 질문과 답변 포인트, 꼬리 질문을 만나 보세요.'],
  ['/backend-interview', '백엔드 면접 질문 총정리: 모범답안과 꼬리질문', 'Java, Spring, JPA, 데이터베이스, 네트워크, 운영체제, Redis, Kafka, 배포와 운영까지 신입 백엔드 개발자 면접 질문과 모범답안, 꼬리질문을 분야별로 모았습니다.'],
  ['/interview', '면접 공통질문 연습', '자기소개부터 마지막 한마디까지, 질문과 모범답안으로 연습하는 개발자 면접 공통질문.'],
  ['/exam', '기업별 전공필기', '기업별 전공필기 유형의 컴퓨터공학 객관식 문제를 실전처럼 풀고 해설을 확인하세요.'],
  ['/topics', '주제별 통합 문제집', '운영체제, 네트워크, 데이터베이스 등 과목별로 모아 푸는 컴퓨터공학 통합 문제집.'],
  ['/calc', '계산 문제 무한 연습', '서브넷, 페이지 교체, 진법 변환 같은 전공 계산 문제를 무한히 연습하세요.'],
  ['/bug-hunt', '버그 찾기', '코드를 읽고 버그의 원인을 찾는 개발자 실전 연습.'],
  ['/duel', '실시간 CS 대결', '같은 10문제로 겨루는 1:1 대결과 단체전. 친구와 함께 CS를 공부하세요.'],
  ['/algo', '알고리즘', '코딩테스트 대비 알고리즘 유형과 풀이를 정리했습니다.'],
  ['/web', '웹 개발 문제집', 'Java, Spring, JPA, 웹 필수지식까지 웹 개발 문제집과 모의고사.'],
  ['/certifications', '추천 자격증', '개발, 데이터, AI, 클라우드 추천 자격증과 공식 접수 사이트 모음.'],
  ['/concepts', '개념 정리', '학습 메일 문제에 나온 개념의 한 줄 정리, 자세한 설명, 심화 학습 질문과 근거가 되는 공식 문서.'],
  ['/tech-blogs','기업 기술블로그', '국내 IT 기업 기술 블로그의 새 글을 매일 모아 읽기 좋게 보여 줍니다.'],
  ['/shorts', '면접 Shorts', '신입 백엔드 면접 질문을 1분 영상으로 정리한 Shorts를 최신순, 조회수순으로 모아 봅니다.'],
  ['/changelog', '패치노트', '마이쿠키의 새 기능과 변경 사항.'],
  ['/all', '모든 학습 메뉴', '전공노트, 문제집, 기업별 필기, 면접 연습, 실시간 대결까지 마이쿠키의 모든 학습 메뉴를 한눈에 보세요.'],
  ['/ai', 'AI 문제집', '머신러닝, 딥러닝, LLM, 자연어 처리, 컴퓨터 비전 등 AI 과목별 객관식 문제와 전체 모의고사.'],
  ['/terms', '서비스 이용약관', '마이쿠키 서비스 이용약관.'],
  ['/privacy', '개인정보 처리방침', '마이쿠키 개인정보 처리방침.'],
];
// 사이트맵에서 뺄 경로(목록 화면이 없고 하위 주소만 있는 곳)
export const NO_SITEMAP = new Set(['/concepts']);
// 검색에 나오지 않아야 하는 화면(계정, 개인 페이지, 메일 링크 등)
// 비밀번호로 보호하는 개인 페이지와 1회용 메일 링크만 막는다(주소가 노출되면 안 되는 곳)
const PRIVATE = /^\/(auth|newsletter|daily|private|p|admin|chanung|x|algorithm)(\/|$)/;
// 공개 주소지만 사람마다 내용이 달라 검색 결과로 쓸모없는 화면(내 계정, 오답노트, 결제 결과, 검색 결과 등)
const PERSONAL = /^\/(account|weak|search|payments|shop|points|quests|stats)(\/|$)/;
const DEFAULT_IMAGE = `${SITE_URL}/og-image.png`;

export function shareImage(path: string) {
  return path === '/cookie-tree' ? SITE_URL + '/cookie/tree-share.jpg' : DEFAULT_IMAGE;
}

export function seoFor(pathname: string) {
  if (pathname === '/') return { ...DEFAULT, index: true };
  const hit = PAGES.find(([path]) => pathname === path || pathname.startsWith(`${path}/`));
  return {
    title: hit ? `${hit[1]} | ${SITE_NAME}` : DEFAULT.title,
    description: hit ? hit[2] : DEFAULT.description,
    index: !PRIVATE.test(pathname) && !PERSONAL.test(pathname),
  };
}

// 사이트맵에 넣는 공개 경로. 홈과 PAGES 가운데 검색에 여는 것만
export function sitemapPaths() {
  return ['/', ...PAGES.map(([p]) => p).filter(p => !NO_SITEMAP.has(p) && seoFor(p).index)];
}

// 테스트처럼 head가 없는 환경에서는 아무것도 하지 않는다
const hasHead = () => typeof document !== 'undefined' && !!document.head;

function setMeta(attr: 'property' | 'name', key: string, value: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', value);
}

function setCanonical(url: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) { el = document.createElement('link'); el.rel = 'canonical'; document.head.appendChild(el); }
  el.href = url;
}

// 제목, 설명, 정규 주소, 공유 미리보기(Open Graph, 트위터 카드), 검색 허용 여부를 head에 쓴다.
// 넘긴 값만 바꾸므로 화면 훅(usePageMeta)이 일부만 덮어쓸 수 있다
export function writeHead({ title, description, path, index, image }: { title?: string; description?: string; path?: string; index?: boolean; image?: string }) {
  if (!hasHead()) return;
  if (title) {
    document.title = title;
    setMeta('property', 'og:title', title);
    setMeta('name', 'twitter:title', title);
  }
  if (description) {
    setMeta('name', 'description', description);
    setMeta('property', 'og:description', description);
    setMeta('name', 'twitter:description', description);
  }
  if (path) {
    setMeta('property', 'og:url', SITE_URL + path);
    setCanonical(SITE_URL + path);
  }
  if (image) {
    setMeta('property', 'og:image', image);
    setMeta('property', 'og:image:alt', title);
    setMeta('name', 'twitter:image', image);
  }
  if (index !== undefined) setMeta('name', 'robots', index ? 'index, follow' : 'noindex, nofollow');
}

// 화면을 옮길 때마다 경로에 맞는 기본값으로 되돌린다(검색 로봇은 자바스크립트를 실행한 뒤 읽는다).
// Layout이 useLayoutEffect로 부르므로, 화면 안의 usePageMeta(useEffect)가 항상 그 뒤에 덮어쓴다
export function applySeo(pathname: string) {
  const { title, description, index } = seoFor(pathname);
  writeHead({ title, description, path: pathname, index, image: shareImage(pathname) });
  if (hasHead()) setMeta('name', 'keywords', DEFAULT.keywords);
}

// 화면마다 제목과 설명을 바꾸는 훅. 데이터가 늦게 오는 화면(개념 정리, 기업 문제집)과
// 권한으로 막는 화면(noindex: true)에서 쓴다. title에는 사이트 이름을 붙이지 않고 넘긴다
export function usePageMeta({ title, description, path, noindex }: { title?: string; description?: string; path?: string; noindex?: boolean } = {}) {
  useEffect(() => {
    writeHead({
      title: title ? `${title} | ${SITE_NAME}` : undefined,
      description,
      path,
      index: noindex ? false : undefined,
    });
  }, [title, description, path, noindex]);
}
