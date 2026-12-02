# 검색 (PostgreSQL pg_trgm)

문제 검색(`/search`)을 브라우저 안 글자 비교에서 서버 DB 검색으로 옮긴다. 관련 깊은 문제가 먼저 나오고, 글자 그대로 맞는 문제가 없으면 비슷한 말이 들어 있는 문제(오타 보정)를 보여 준다.

## 왜 PostgreSQL인가

| 방식 | 판단 |
|---|---|
| 브라우저 검색(지금) | 서버 비용은 없지만 관련도 순서, 오타 보정이 없다. 서버 장애 때 대신하는 길로 남긴다 |
| Elasticsearch, OpenSearch | 자바 기반이라 1GB 안팎이 든다. 홈서버 8GB에서 남는 자리(약 1.5GB)를 거의 다 쓴다 |
| Meilisearch | 200~300MB로 가볍지만 컨테이너와 색인 동기화가 하나 더 생긴다 |
| **PostgreSQL pg_trgm** | 이미 돌고 있는 DB의 기본 확장이라 메모리 추가가 없다. 문서 수천 개 규모에서 수십 ms 안에 끝난다 |

검색 대상은 문서 2,305개(약 62만 자)라 전용 검색 엔진 없이 충분하다. 검색은 `SearchService` 한 곳에서만 부르므로, 나중에 서버를 늘리면 그 뒤만 다른 엔진으로 바꾸면 된다.

## 구조

```
화면 문제은행(frontend/src/data)
  └─ scripts/export-search-bank.mjs ─→ backend/src/main/resources/search-bank.json
                                          └─ 서버 시작 시 SearchIndexLoader ─→ search_documents 테이블
화면 /search ─ GET /api/v1/search?q= ─→ SearchService ─→ PostgreSQL (pg_trgm GIN 인덱스)
          └─ 실패하거나 3초 안에 답이 없으면 브라우저 검색으로 대신
```

- **원본은 화면 코드의 문제은행**이다. 대결 정답표(`duel-bank.json`)와 같은 방식으로 검색용 JSON을 뽑아 백엔드에 넣는다. 문제은행을 고치면 `node --import ./scripts/extensionless-loader.mjs scripts/export-search-bank.mjs`를 다시 실행한다. `npm run check:search-bank`(CI)가 낡은 파일을 잡는다.
- **search_documents 테이블은 언제 지워도 다시 만들어진다.** 서버가 뜰 때마다 한 트랜잭션에서 지우고 다시 넣는다(2,305건, 1초 안팎). 넣는 동안 들어온 검색은 MVCC 덕분에 예전 내용을 본다.
- 운영과 스테이징은 DB가 나뉘어 있어 서로 영향이 없다.

### 테이블

| 열 | 내용 |
|---|---|
| `bank`, `ref_id` | 문제은행 키와 문제 번호(함께 유일). 화면이 결과를 자기 문제 데이터로 이어 그린다 |
| `title` | 문제 글(200자까지) |
| `body` | 토픽, 지문, 코드, 문제, 보기, 정답, 해설을 줄바꿈으로 합친 글. 결과 미리보기를 자르는 데 쓴다 |
| `search_text` | `title`과 `body`를 소문자로 합친 글. 검색은 이 열만 본다 |

인덱스는 `ddl-auto`가 만들지 못하므로 `SearchIndexLoader`가 PostgreSQL에서만 직접 만든다.

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;  -- PostgreSQL 13부터 신뢰 확장이라 DB 주인 계정이면 만들 수 있다
CREATE INDEX IF NOT EXISTS idx_search_documents_trgm ON search_documents USING gin (search_text gin_trgm_ops);
```

확장을 만들지 못하면(권한, 다른 DB) 경고만 남기고 인덱스와 유사도 없이 LIKE로 찾는다. 서버 시작은 막지 않는다.

## 검색 쿼리

검색어는 앞뒤 공백을 없애고 소문자로 바꾼다. 1~100자만 받고(넘으면 `SEARCH_QUERY_INVALID`, 400), 띄어 쓴 단어는 앞의 5개까지 쓴다. LIKE의 `%`, `_`, `\`는 글자 그대로 찾도록 이스케이프한다.

1. **글자 그대로 찾기:** 단어가 모두 들어 있는 글을 찾는다.
   ```sql
   SELECT ..., COUNT(*) OVER () AS total,
          (CASE WHEN LOWER(title) LIKE '%교착%' THEN 1 ELSE 0 END + ...) AS title_score,
          word_similarity('교착 상태', search_text) AS score
   FROM search_documents
   WHERE search_text LIKE '%교착%' AND search_text LIKE '%상태%'
   ORDER BY title_score DESC, score DESC, id LIMIT 50;
   ```
   제목에 단어가 많이 들어 있는 문제가 먼저, 그다음 검색어와 비슷한 정도(`word_similarity`)가 높은 순서다.
2. **오타 보정:** 1이 비었고 검색어가 3자 이상이면 `search_text %> '검색어'`로 비슷한 단어가 있는 글을 찾는다. `word_similarity`가 `pg_trgm.word_similarity_threshold`(기본 0.6) 이상인 글이고, 같은 GIN 인덱스를 탄다. 응답의 `fuzzy`가 `true`가 되고 화면은 "비슷한 말이 들어 있는 문제"라고 알린다.

### 알아 둘 한계

- **두 글자 이하 단어**(예: "락")는 trigram을 만들 수 없어 인덱스가 걸러 주지 못하고 사실상 전체를 훑는다. 문서 수천 개라 체감 속도는 괜찮다.
- **조사:** PostgreSQL 전문 검색(tsvector)에는 한국어 사전이 없다. 부분 문자열 검색이라 "트랜잭션은"도 "트랜잭션"으로 찾힌다.
- **DB 로캘:** pg_trgm은 로캘이 글자로 보는 문자만 trigram으로 만든다. 로캘이 `C`면 한글이 trigram이 되지 않아 인덱스와 오타 보정이 힘을 잃는다. 홈서버 이미지(`postgres:18-alpine`)는 기본 로캘이 `en_US.utf8`이라 한글을 글자로 본다. `SHOW lc_ctype;`로 확인한다. `SearchPostgresTest`가 같은 이미지에서 이를 확인한다.

## API

`GET /api/v1/search?q=교착상태` (로그인 없음)

```json
{
  "query": "교착상태",
  "total": 12,
  "fuzzy": false,
  "items": [{ "bank": "csnote", "id": "os-3", "title": "교착상태가 일어나는 네 가지 조건은?", "snippet": "…교착상태(Deadlock)는…" }]
}
```

- `items`는 관련도 순으로 50개까지, `total`은 조건에 맞는 전체 수다.
- 요청 제한: `TrafficGuard`의 `search` 묶음, IP당 1분 120번(Redis를 켜면 Redis로 센다). 화면은 입력을 멈추고 250ms 뒤에만 묻는다.
- 색인을 아직 다 넣지 못했거나 꺼져 있으면 `SERVICE_UNAVAILABLE`(503)을 돌려준다.

## 꺼짐 스위치와 대신하는 길

- 환경변수 `SEARCH_ENABLED`(기본 `true`). `false`면 색인을 넣지 않고 API는 503을 돌려준다. `deploy/homeserver/.env.example`, `docker-compose.yml`에 같이 적었다.
- 화면은 서버가 오류를 내거나 3초 안에 답하지 않으면 지금까지의 브라우저 검색(단어가 모두 들어 있는 문제) 결과를 보여 주고 "기본 검색으로 찾았습니다"라고 덧붙인다. 서버 답을 기다리는 동안에도 브라우저 결과를 먼저 보여 준다.

## 메모리

새 컨테이너가 없다. 색인은 PostgreSQL에 문서 2,305건(본문 약 1.6MB)과 GIN 인덱스(수 MB)가 늘 뿐이라 `postgres` 컨테이너의 `mem_limit: 768m` 안에서 `shared_buffers=128MB`로 충분하다.

## 확인 방법

- `SearchTest`(H2): 모든 단어 포함, 제목 일치 우선, 대소문자, LIKE 특수문자 이스케이프, 잘못된 검색어 400.
- `SearchPostgresTest`(Testcontainers, `postgres:18-alpine`, Docker가 있을 때): 실제 문제은행 전체 적재, GIN 인덱스 생성, `EXPLAIN`에 `idx_search_documents_trgm`이 나오는지, 오타("데이터베이쓰")로 비슷한 문제를 찾는지.
- 홈서버에서 실행 계획 보기:
  ```sql
  EXPLAIN ANALYZE SELECT id FROM search_documents WHERE search_text LIKE '%트랜잭션%';
  ```
  문서 수가 적으면 플래너가 순차 탐색을 고를 수 있다. 인덱스를 쓸 수 있는지만 볼 때는 `SET enable_seqscan = off;` 뒤에 본다.

## 2단계: 노트와 기술블로그, 종류 탭

- **색인 범위**: `search-bank.json`에 문제(question) 말고도 전공노트(note, `CS_NOTES`)와 웹노트(web, `WEB_ESSENTIALS`)를 넣는다. 노트 행에는 화면의 그 문답으로 가는 링크(`/notes#번호`, `/web-essentials#번호`)를 단다. 본문은 질문과 모범답안이고 3000자로 자른다.
- **테이블**: `search_documents`에 `kind`(question, note, web)와 `url` 열을 더했다. 이미 있는 행이 있어도 열을 더할 수 있게 둘 다 비어 있을 수 있고, 비어 있는 `kind`는 question으로 본다.
- **기술블로그**: 매일 모으는 `news_articles`를 따로 복사하지 않고 바로 찾는다(기술 출처만, 제목과 요약). 인덱스와 쿼리가 같은 식을 써야 GIN 인덱스를 타므로 `LOWER(title || ' ' || COALESCE(summary, ''))`에 trigram 인덱스(`idx_news_articles_search_trgm`)를 건다.
- **API**: `GET /api/v1/search?q=&kind=all|question|note|web|tech`. 응답에 `kind`, 종류별 맞는 수 `counts`, 항목마다 `kind`와 `url`이 붙는다. 예전 필드(`bank`, `id`, `title`, `snippet`)는 그대로라 예전 화면도 깨지지 않는다. 잘못된 `kind`는 `INVALID_REQUEST`.
- **순서**: all이면 문서 쿼리(제목 일치, 유사도 순)와 기술블로그 쿼리(제목 일치, 최신순)를 합쳐 제목에 든 단어 수로 다시 정렬한다(같으면 각 쿼리 순서 유지).
- **바뀐 때만 다시 넣기**: 파일의 SHA-256을 `search_index_state`에 적어 두고, 같으면서 행이 있으면 넣지 않는다. 재시작이 잦아도 2500여 행을 매번 지우고 넣지 않는다.
- **화면**: 종류 탭(전체, 문제, 전공노트, 웹노트, 기술블로그)에 맞는 수를 붙인다. 문제는 예전처럼 해설까지 펼쳐 보이고, 노트와 기술블로그는 제목, 미리보기, 링크 카드다. 서버가 실패하면 브라우저 검색으로 문제만 찾는다(`check:search-page`).

## 3단계: 의미 검색(pgvector, 하이브리드)

글자가 일치해야만 찾는 한계(예: "데드락"으로 "교착상태" 문제를 못 찾음)를 뜻으로 찾는 검색으로 보완한다.

- **확장**: PostgreSQL `vector` 확장(pgvector 0.8). 홈서버 DB를 공식 `postgres:18-alpine`에 pgvector만 더한 이미지(`deploy/homeserver/postgres/Dockerfile`)로 바꾼다. 같은 Alpine(musl)이라 문자열 정렬 규칙이 그대로여서 기존 데이터와 인덱스를 다시 만들 필요가 없다.
- **임베딩**: Gemini 임베딩(쿠키 도우미와 같은 `gemini-embedding-001`, 768차원, 길이 1로 맞춤). 글은 RETRIEVAL_DOCUMENT, 검색어는 RETRIEVAL_QUERY. 바꿔 끼울 수 있게 `SearchEmbedder`로 감쌌다(시험은 가짜).
- **저장**: `search_vectors(kind, ref, content_hash, embedding vector(768))`와 HNSW 인덱스(`vector_cosine_ops`). 글 해시가 같으면 다시 만들지 않아 서버를 다시 켜도 임베딩 요청이 없다. 처음 한 번 2500여 건을 50건씩 나눠 채우고(약 1분), 새 기술블로그 글은 6시간마다 채운다. 없어진 글의 벡터는 지운다.
- **검색**: 검색어를 임베딩해(최근 500개 기억, 하루 `SEARCH_SEMANTIC_DAILY_LIMIT`개까지) 코사인 거리 `<=>`로 가까운 30개를 고르고, 거리가 `SEARCH_SEMANTIC_MAX_DISTANCE`(기본 0.5) 넘는 글은 뺀다.
- **합치기(RRF)**: 글자 검색 순위와 의미 검색 순위에서 각각 `1/(60 + 순위)`를 더해 다시 줄 세운다. 양쪽에서 찾은 글이 가장 위로 오고, 의미 검색이 없으면 글자 검색 순서가 그대로다. 항목마다 `match`(keyword, meaning, both)를 붙이고 화면은 meaning에 "뜻이 비슷함" 표시를 단다.
- **꺼짐**: vector 확장이 없거나(공식 이미지, 시험용 H2), `GEMINI_API_KEY`가 없거나, `SEARCH_SEMANTIC_ENABLED=false`, 하루 상한을 넘거나, 임베딩 요청이 실패하면 글자 검색만 한다. 그래서 DB 이미지를 바꾸기 전에 배포해도 지금과 똑같이 돈다.
- **시험**: `SearchFusionTest`(RRF 규칙), `SearchSemanticPostgresTest`(pgvector 이미지에서 "데드락"이 교착상태 문제를 meaning으로 찾고, 글자로도 맞으면 both, HNSW 인덱스 확인. CI에서 실행).
- **홈서버 바꾸는 법**: `docs/homeserver.md` "의미 검색 켜기(pgvector)".

## 진행 상황

- [x] 3단계: 의미 검색 코드, pgvector 이미지, 시험(위 "3단계" 참고)
- [ ] 홈서버 DB를 pgvector 이미지로 바꾸고 두 DB에 vector 확장 만들기(백업 뒤, 스테이징부터)

- [x] 설계 정리(이 문서)
- [x] 검색용 문제 JSON 내보내기(`export-search-bank.mjs`, `check:search-bank`)
- [x] `search_documents` 테이블과 시작 시 적재, pg_trgm GIN 인덱스(`SearchIndexLoader`)
- [x] 검색 API `GET /api/v1/search`, 오류 코드 `SEARCH_QUERY_INVALID`, 요청 제한 `search` 묶음
- [x] 환경변수 `SEARCH_ENABLED`(`.env.example`, `docker-compose.yml`)
- [x] 시험(`SearchTest`, `SearchPostgresTest`)
- [x] 검색 화면을 서버 검색으로 바꾸고 실패 시 브라우저 검색으로 대신
- [ ] 스테이징에서 `EXPLAIN ANALYZE` 결과와 응답 시간을 재서 이 문서에 남기기
- [x] 2단계: 전공노트, 웹노트, 기술블로그 글도 한곳에서 찾기, 종류 탭, 바뀐 때만 다시 넣기(위 "2단계" 참고)

## 쿠키 도우미와 문제 연결

문제 링크와 쿠키 도우미는 PostgreSQL의 `search_documents`에서 같은 `(bank, ref_id)`를 사용한다. 검토된 자체 제작 공개 문항에만 번호를 붙인 보기와 공식 해설을 추가한다. 검색 본문과 임베딩 입력은 그대로 사용하므로 답변 데이터 변경만으로 재임베딩하지 않는다. 도우미는 정확한 문항 조회에 벡터를 쓰지 않고, 설명이 없는 꼬리질문의 참고 자료는 기존 도우미용 공개 색인에서 검색한다.
