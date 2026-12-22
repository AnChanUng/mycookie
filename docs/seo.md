# 검색 노출 (구글, 네이버, 다음)

## 사이트에 들어 있는 것
- `frontend/index.html`: 기본 제목, 설명, 공유 미리보기(Open Graph), 구조화 데이터(WebSite)
- `frontend/src/seo.ts`: 화면을 옮길 때마다 제목, 설명, 정규 주소(canonical), 공유 미리보기(Open Graph, 트위터 카드), robots를 바꾼다. 공개 화면 목록도 여기 있다
- 화면 안에서 제목을 바꿀 때는 `usePageMeta({ title, description, path, noindex })`를 쓴다. Layout이 경로 기본값을 먼저 쓰고 이 훅이 덮어쓴다(기업 문제집, 개념 정리)
- `RoleGate`로 막는 화면과 없는 주소는 `usePageMeta`로 noindex가 붙는다. 권한 화면은 PAGES와 사이트맵에 넣지 않는다
- `frontend/index.html`: 기본 메타, theme-color, 구조화 데이터(WebSite, Organization)
- `frontend/public/robots.txt`, `frontend/public/sitemap.xml`, `frontend/public/og-image.png`
- `frontend/scripts/prerender-seo.mjs`: `npm run build` 마지막에 공개 화면마다 `dist/<경로>.html`을 만든다.
  제목, 설명과 함께 본문 글(웹 필수지식 전체 문답, 전공노트 전체)을 미리 넣어 자바스크립트를 실행하지 않는 검색 로봇도 읽게 한다.
  사람이 열면 React가 같은 자리를 다시 그린다.
  사이트맵에 넣는 기업 문제집(`/exam/cu` 등)도 `dist/<허브>/<문제집>.html`을 만든다. 없으면 nginx가 홈 HTML을 내보내 원본 HTML의 제목과 정규 주소가 홈으로 읽힌다. 제목과 설명은 화면과 같은 `companyTitle`, `companyDescription`(`examQuestions.ts`)을 쓴다.
- 검색어 목표: 컴퓨터공학(컴공) 전공 공부, 웹개발 공부, 백엔드 공부, CS 기술면접. 제목, 설명, 메인 소개 문장에 넣어 두었다

새 공개 화면을 만들면 `seo.ts`의 PAGES에 추가하고 `npm run seo:sitemap`으로 `sitemap.xml`을 다시 만든다(기업 문제집 주소도 함께 들어간다). CI의 `check:sitemap`이 목록과 파일이 다르면 실패하고, `check:seo`가 화면별 head 변경과 noindex를 확인한다.

## 검색 엔진 등록 (운영자가 한 번 하는 일)
1. 구글 서치 콘솔: 속성 추가(URL 접두어 `https://mycookie.dev`) → HTML 태그 방식의 값을 `index.html`의 `google-site-verification`에 넣고 배포 → 확인 → Sitemaps에 `sitemap.xml` 제출
2. 네이버 서치어드바이저: 사이트 등록 → HTML 태그 값을 `naver-site-verification`에 넣고 배포 → 확인 → 요청 메뉴에서 사이트맵 제출, robots.txt 수집 요청
3. 다음 검색등록(웹마스터도구): 사이트 등록 후 안내하는 인증 줄을 `robots.txt` 맨 위에 넣고 배포
4. (선택) Bing 웹마스터 도구: 구글 서치 콘솔에서 가져오기

반영까지 보통 며칠에서 몇 주 걸린다.

## 홈서버 nginx에서 내보내는 방법
화면은 홈서버의 nginx 컨테이너가 빌드 결과(`dist`)를 그대로 내보낸다. robots.txt, sitemap.xml, og-image.png와 검색용 HTML도 `dist`에 들어 있다.
- `/notes` 요청은 `try_files $uri $uri.html $uri/ /index.html;`로 `notes.html`을 준다. 맞는 파일이 없으면 앱(`index.html`)을 준다
- 개인 페이지와 메일 링크 경로에는 nginx가 `X-Robots-Tag: noindex, nofollow`를 붙인다. 환경 전체를 막는 값은 `ROBOTS_HEADER`로 받는다
- 보안 헤더의 원본은 `frontend/vercel.json`이다. 고친 뒤 `node frontend/scripts/export-nginx-headers.mjs`로 nginx 헤더 파일을 다시 만든다. `check:nginx-headers`가 두 파일이 어긋나면 실패한다
