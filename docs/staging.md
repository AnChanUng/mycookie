# 스테이징과 운영 환경

| 환경 | 기본 브랜치 | 접속 | 데이터베이스 |
| --- | --- | --- | --- |
| 로컬 | 작업 브랜치 | Vite 개발 서버와 로컬 Spring Boot | 로컬 PostgreSQL |
| 스테이징 | `dev` | [staging.mycookie.dev](https://staging.mycookie.dev) | `cookie_staging` |
| 운영 | `master` | [mycookie.dev](https://mycookie.dev) | `cookie_prod` |

스테이징과 운영은 한 홈서버에서 각각 별도 Nginx와 Spring Boot 컨테이너로 실행됩니다. Cloudflare Tunnel이 호스트명으로 환경을 구분하고 Nginx가 같은 주소의 `/api/` 요청을 해당 백엔드로 전달합니다. PostgreSQL 인스턴스를 공유하며 DB와 접속 계정, Redis 키 접두어와 관리자 키를 환경별로 구분합니다.

스테이징 외부 접근은 Cloudflare Access로 관리합니다. 로컬에서 API를 함께 확인할 때는 프런트엔드의 `VITE_API_URL`에 로컬 API 주소를 지정할 수 있습니다.

## 배포 흐름

1. 최신 `dev`에서 작업 브랜치를 만들고 검증한 뒤 `dev`로 PR을 올립니다.
2. `dev`가 갱신되면 홈서버가 바뀐 스테이징을 배포합니다. 스테이징에서 로그인과 변경한 기능을 확인합니다.
3. GitHub Actions가 갱신한 `dev` → `master` 배포 PR을 관리자가 병합합니다. 홈서버는 기본 5분 간격으로 브랜치를 확인해 바뀐 환경을 다시 배포합니다.

자동 배포는 `backend/`나 `frontend/`가 바뀐 경우에만 컨테이너를 다시 띄웁니다. 애플리케이션 Compose 설정(`deploy/homeserver/docker-compose.yml`)만 바뀐 PR은 병합 뒤 홈서버에서 `deploy/homeserver/deploy.sh --force`로 다시 배포해야 적용됩니다. 코드와 Compose 설정을 함께 바꾼 PR도 같습니다. 예를 들어 `frontend/` 코드와 백엔드의 Compose 환경값을 함께 바꾸면 자동 배포는 프런트엔드만 다시 띄우므로, 백엔드에 새 설정을 적용하려면 `--force`로 다시 배포합니다.

홈서버 구성 개요는 [홈서버 가이드](homeserver.md), 브랜치와 병합 규칙은 [기여 가이드](../CONTRIBUTING.md)를 참고하세요. 예전 클라우드 환경에서 홈서버로 옮긴 과정은 [이전 기록](blog/2026-11-gram-onprem/post.md)에 있습니다.
