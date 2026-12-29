# 홈서버 운영 개요

마이쿠키는 한 대의 홈서버에서 Docker Compose로 운영합니다. Cloudflare Tunnel이 환경별 Nginx로 요청을 보내고 Nginx가 API 요청을 Spring Boot에 전달합니다. 운영과 스테이징은 애플리케이션과 DB를 분리합니다.

## 배포와 복구

작업을 스테이징에서 검증한 뒤 운영에 배포합니다. 배포 결과는 애플리케이션 상태와 모니터링 지표로 확인합니다. 코드 변경을 되돌리는 절차와 DB를 복구하는 절차는 별도로 관리합니다. DB 백업은 외부에도 암호화해 보관하며 스테이징에서 복구를 검증합니다.

- [스테이징과 운영 환경](staging.md)
- [모니터링 구성과 로그](monitoring.md)
- [인프라 이전 기록](blog/2026-11-gram-onprem/post.md)

자동 배포(`deploy.sh`)는 5분마다 돕니다. 운영과 스테이징 중 한쪽이 실패해도 다른 쪽은 계속 배포합니다. 실패한 쪽은 `/srv/devcookie/.deploy-status`에 남고 스크립트는 1로 끝나며, `healthcheck.py`가 Mattermost로 한 번 알리고 회복하면 다시 알립니다. 원인은 `journalctl -u devcookie-deploy.service -n 100`으로 봅니다.

## 스터디 풀이와 노션 연결

웹에서 저장한 코드와 회고는 홈서버 PostgreSQL에 바로 남습니다. 노션으로 아직 보내지 못한 편집은 서버를 다시 시작해도 남습니다. 노션의 같은 풀이가 다른 내용으로 바뀌면 양쪽 버전을 보존합니다. 내용을 확인해 한쪽을 맞추면 다음 동기화 때 반영합니다.

홈서버 `.env`의 `ALGORITHM_NOTION_KEY`에 해당하는 연결에 문제은행 DB와 풀이 DB의 읽기, 추가, 수정 권한을 부여합니다. `ALGORITHM_NOTION_PROBLEM_DB`에는 원본 문제은행의 데이터베이스 ID를 넣습니다. 풀이 DB ID는 `ALGORITHM_NOTION_SOLUTION_DB`에 지정할 수 있으며 비워 두면 웹에서 저장한 풀이를 보낼 때 문제은행의 `문제풀이` 관계에서 찾습니다. [노션 연결 권한](https://developers.notion.com/reference/capabilities)

홈서버 설정을 수정한 뒤 운영 백엔드 컨테이너를 다시 생성합니다. `/api/v1/algorithm/status`에서 DB 조회가 404이면 해당 원본 DB의 ID와 연결 권한을 확인합니다. 사이트 공개와 API 연결은 별도로 설정합니다.

## 메모리 상한

8GB 노트북에서 WSL에 6GB를 줍니다(`.wslconfig`의 `memory=6GB`). 컨테이너 상한(`mem_limit`)의 합계는 리눅스와 Docker 몫 512MB를 뺀 **5,632MB**를 넘기지 않습니다. 지금 합계는 4,896MB입니다.

- 컨테이너를 추가하거나 상한을 바꾸면 `python deploy/check_memory_limits.py`로 표와 합계를 봅니다(PyYAML 필요). 상한이 빠졌거나 예산을 넘으면 PR 검사가 실패합니다.
- 배포 빌드는 이 상한 밖에서 메모리를 쓰므로, `deploy.sh`가 빌드 직전에 남은 메모리를 따로 확인합니다.
- WSL 메모리를 바꾸면 `check_memory_limits.py`의 `BUDGET_MB`와 이 절도 같이 고칩니다.

## 홈서버가 꺼졌을 때 점검 안내 띄우기

홈서버가 꺼지면 Cloudflare가 `502`나 `530` 오류 화면을 보여 줍니다. 이때는 홈서버가 아니라 Cloudflare에서 안내 화면을 내보내야 해서, `deploy/cloudflare/maintenance-worker.js`를 Cloudflare Worker로 겁니다. 평소 요청은 그대로 홈서버로 넘기고, 홈서버가 응답하지 못할 때(502, 504, 520~530, 연결 실패)만 화면에는 점검 안내를, API에는 `{code, error}` 모양의 503을 돌려줍니다.

1. Cloudflare 대시보드 → Workers 및 Pages → 만들기 → Worker를 만들고, 편집 화면에 이 파일 내용을 그대로 붙여 넣어 배포합니다.
2. 그 Worker의 설정 → 도메인 및 경로 → 경로 추가에서 `mycookie.dev/*`(영역 mycookie.dev)를 겁니다. 요청 한도를 넘으면 원래대로 홈서버로 보내도록 "실패 시 열림"을 고릅니다.
3. 홈서버가 살아나면 경로를 지워도 되고, 그대로 둬도 평소에는 응답을 바꾸지 않습니다.

무료 요금제는 Worker 요청이 하루 10만 건까지입니다. 이 Worker는 장애 대비용일 뿐이라, 빼도 사이트는 그대로 돕니다.

## DB 백업

매일 새벽 4시에 `backup.sh`가 운영과 스테이징 DB를 덤프하고, 설정에 따라 클라우드와 외장 디스크에도 둡니다.

- DB 하나가 실패해도 나머지는 계속합니다. 실패한 단계는 `/srv/devcookie/.backup-status`에 남고 스크립트는 1로 끝납니다.
- 오래된 백업은 새 백업을 같은 곳에 만든 뒤에만 지웁니다. 실패가 이어져도 남은 정상 백업은 지우지 않습니다.
- `healthcheck.py`가 1분마다 실패 기록과 최근 덤프를 봅니다. 실패했거나, 26시간 안에 만든 덤프가 없거나, 파일이 10KB보다 작으면 Mattermost로 한 번 알리고 회복하면 다시 알립니다.
- 원인 보기: `journalctl -u devcookie-backup.service -n 50`
- 되살아나는지 시험(한 달에 한 번 권장): `sudo -u devcookie /srv/devcookie/app/deploy/homeserver/restore-test.sh`. 스테이징 DB를 운영 백업으로 덮어씁니다.
- 되살리기: `sudo -u devcookie /srv/devcookie/app/deploy/homeserver/restore.sh <덤프 파일> <cookie_prod|cookie_staging>`. 덤프를 끝까지 읽어 본 뒤에만 백엔드를 멈추고 DB를 비웁니다. 파일이 없거나 잘렸으면 DB를 건드리지 않고 끝납니다.

## 디스크(C:) 관리

홈서버의 리눅스 디스크는 Windows C: 위의 가상 디스크 파일(`ext4.vhdx`)입니다. C:가 가득 차면 리눅스 쪽 쓰기가 실패해(I/O error) 서버 전체가 멈춥니다. 2026-12-16~19 장애가 이 경우로, 5분마다 도는 배포가 남긴 Docker 빌드 캐시가 약 59GB 쌓였습니다.

- `deploy.sh`는 배포가 끝날 때(실패해도) 쓰지 않는 이미지와 사흘 지난 빌드 캐시를 지우고, 남은 캐시는 오래 안 쓴 것부터 지워 10GB까지만 둡니다.
- `healthcheck.py`는 C: 사용률이 90%를 넘으면 Mattermost로 알립니다. `devcookie-health.timer`가 설치되어 켜져 있어야 합니다.
- 사용량 확인(Windows PowerShell): `wsl -d <배포판> -u root -e bash -c 'df -h /; docker system df'`

리눅스 안에서 지운 만큼 vhdx 파일이 저절로 줄지는 않습니다. C:를 돌려받으려면 정리 뒤 압축합니다. 압축하는 동안 사이트가 몇 분 내려갑니다.

1. 정리: `docker builder prune -af`, `docker image prune -af`, `fstrim -av`(배포판 안에서 root로)
2. 관리자 PowerShell에서 `wsl --shutdown`
3. `diskpart`에서 `select vdisk file="<ext4.vhdx 경로>"`, `attach vdisk readonly`, `compact vdisk`, `detach vdisk`
4. 배포판을 다시 띄웁니다. 터미널을 닫아도 배포판이 꺼지지 않게 Windows 작업 스케줄러에 `wsl.exe -d <배포판> -u root -- sleep infinity`를 시작 시 · 로그온 시 실행으로 등록해 둡니다.
