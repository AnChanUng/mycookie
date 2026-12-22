# 쿠키 도우미 검색 평가 · 2026-11-21

## 측정 결과

기존 `backend/src/test/resources/rag/eval-set.json`의 113문항을 그대로 사용했다. 정답 경로가 있는 88개에서 서로 다른 문서 5개를 반환한다. 나머지 25개도 검색 결과를 기록하되 Hit의 분모에서는 제외한다.

| 방식 | Hit@1 | Hit@5 | 상태 |
|---|---:|---:|---|
| BM25 | 73/88 (82.95%) | 85/88 (96.59%) | 공개 자료 503조각에서 측정 |
| Gemini + BM25 + RRF | 80/88 (90.91%) | 88/88 (100%) | 2026-11-23 홈서버 Java 17, gemini-embedding-001 실제 호출, 113문항 평가 완료 |

하이브리드 검색은 BM25에서 놓친 a60, a81, a86의 정답도 상위 5개에서 찾았다. 이 평가에서는 답변 모델을 호출하지 않았다. 자료 밖 25문항의 답변 거부율, 실제 답변의 사실성, 스테이징 메모리와 응답 시간은 별도 검토한다.

## 벡터 저장소: pgvector

조각 임베딩은 PostgreSQL `chatbot_chunks`에 둔다. DB에 pgvector가 있으면 `embedding` 칸을 `vector(768)`로 두고 HNSW 인덱스(`idx_chatbot_chunks_hnsw`, 코사인 거리)로 질문과 가까운 조각 20개를 DB에서 찾는다. 예전 `real[]` 칸은 같은 값을 `vector`로 바꿔 옮기므로 임베딩 API를 다시 부르지 않는다. 자료가 바뀌어 쓰지 않게 된 조각은 지운다. pgvector가 없으면 예전처럼 `real[]`로 두고 서버 메모리에서 비교한다. 지금 어느 쪽인지는 `/api/v1/chatbot/status`의 `vectorStore`(`pgvector` 또는 `memory`)로 본다. BM25는 조각이 적어 계속 메모리에서 계산한다.

메모리 직접 비교와 pgvector 검색의 Hit@5, 벡터 단계 지연(p50, p95), 상위 20개 일치 수는 pgvector가 있는 평가용 DB에서 아래처럼 잰다. 평가용 테이블을 만들었다 지우므로 운영 DB를 가리키지 않는다. 결과는 `backend/build/reports/chatbot-pgvector-compare.json`에 남는다. 벡터는 하이브리드 평가와 같은 `build/chatbot-eval-cache`를 쓰고, 캐시가 없으면 `GEMINI_API_KEY`로 임베딩 API를 부른다.

~~~powershell
$env:CHATBOT_PGVECTOR_URL = "jdbc:postgresql://localhost:5432/평가용DB"
$env:CHATBOT_PGVECTOR_USER = "..."; $env:CHATBOT_PGVECTOR_PASSWORD = "..."
.\gradlew.bat test --tests com.csstudy.backend.chatbot.ChatbotPgvectorEvalTest --rerun-tasks
~~~

## 재정렬: 넣지 않음 (2026-12-02)

검색 후보를 한 번 더 점수 매겨 순서를 바꾸는 재정렬을 같은 113문항으로 쟀다. 결론은 하이브리드 검색 위에서 재정렬이 정확도를 올리지 못해 운영 코드에 넣지 않는다는 것이다.

cross-encoder 모델은 BM25 상위 10개 후보(정답 포함 87/88)를 다시 매겼다. 응답 시간은 개발 PC에서 잰 값이다.

| 재정렬 | Hit@1 | 질문당 p50 |
|---|---:|---:|
| 없음 (BM25) | 83.0% | 없음 |
| mmarco-mMiniLMv2 (q8) | 79.5% | 0.9초 |
| bge-reranker-base (int8) | 72.7% | 2.2초 |
| bge-reranker-v2-m3 (int8) | 83.0% | 6.8초 |

Gemini(gemini-flash-lite-latest)가 후보마다 0~3점을 매기는 재정렬은 BM25 후보에서는 Hit@1을 83.0%에서 85.2%로 올렸다. 그러나 운영과 같은 하이브리드 후보(스테이징 pgvector, 상위 20개 일치 2260)에서는 오히려 떨어졌다.

| 하이브리드 후보 | Hit@1 | Hit@5 | MRR@5 | 질문당 p50 |
|---|---:|---:|---:|---:|
| 재정렬 없음 | 90.9% | 100% | 0.949 | 없음 |
| Gemini 재정렬 | 87.5% | 100% | 0.936 | 823ms |

재정렬 점수로 답변 거부를 정하면 답할 수 있는 88문항 중 9개를 거부했고, 자료 밖 25문항 중 3개에는 답했다. 질문마다 API 호출이 하나 더 늘고 약 0.8초가 더 걸리므로 넣을 이유가 없다. 측정 코드는 `RerankEvalTest`(cross-encoder는 `RERANK_MODELS`, Gemini는 `GEMINI_RERANK=1`일 때만 돈다)에 남겨 자료가 크게 늘면 다시 잰다.

## 이전 실험: 로컬 모델 RAG (2026-11-18)

지금 구성을 정하기 전에 임베딩과 재정렬을 모두 로컬 모델로 돌리는 구성을 쟀다. 정확도는 좋았지만 모델 컨테이너 두 개가 약 14GB를 쓰고 CPU 재정렬이 질문당 10초를 넘어 8GB 홈서버에 올리지 않았다. 코드는 `rag` 프로필(`application-rag.yml`)에서만 켜지고 운영에서는 쓰지 않는다.

- **구성:** 학습 문서 109개를 538조각으로 나누고 `BAAI/bge-m3`(TEI, 1,024차원)로 임베딩해 ChromaDB 1.5.9에 저장. 벡터 상위 후보를 `BAAI/bge-reranker-v2-m3`(TEI)로 재정렬.
- **평가:** 아래 113문항과 같은 평가셋. 답할 수 있는 88개, 자료에 없는 25개. `RagEvalTest`(`RAG_EVAL=1`일 때만 실행).

| 지표 (88문항) | 벡터 검색만 | 재정렬 후 |
| --- | ---: | ---: |
| Hit@1 | 86.4% | 96.6% |
| Hit@3 | 95.5% | 98.9% |
| Hit@5 | 98.9% | 98.9% |
| MRR@5 | 0.911 | 0.977 |

| 근거 없는 질문 거부 | 벡터 유사도 기준 | 재정렬 점수 기준 |
| --- | ---: | ---: |
| 기준값 | 0.540 | 0.057(설정 0.05) |
| 답할 수 없는 질문에 답하려 한 비율 | 12.0% (3/25) | 0% (0/25) |
| 답할 수 있는 질문을 거부한 비율 | 3.4% (3/88) | 1.1% (1/88) |

| 1차 후보 수 (로컬 CPU) | Hit@1 | 재정렬 포함 p50 | p95 |
| --- | ---: | ---: | ---: |
| 20개 | 96.6% | 25.4초 | 30.8초 |
| 10개 | 96.6% | 12.9초 | 16.4초 |

벡터 검색만은 p50 약 250ms였다. 거부 기준값을 같은 평가셋으로 골랐으므로 실제보다 낙관적일 수 있다. 답변 문장을 근거와 대조하는 기준(`GroundingCalibrationTest`)은 0.30에서 근거 있는 문장 오판 0/30, 근거 없는 문장 통과 0/30이었다. 근거 있는 문장을 문서에서 그대로 가져온 쉬운 조건이며, LLM 답변 단계의 정확도는 재지 않았다.

## 로컬 평가

### 공개 안내 반복 질문 (2026-12-03)

일반 채팅에서 Gemini가 공개 안내 하나를 선택하고 서버가 그 안내 원문을 반환한 경우, 다음 동일 질문은 Spring Boot 프로세스의 LRU 캐시에서 답한다. 키는 앞뒤 공백을 제거한 질문의 SHA-256이고 값은 공개 안내와 출처 번호다. 최대 256개를 유지하고 재시작하면 비워진다. 개인별 잔여 횟수는 요청마다 PostgreSQL에서 계산한다. 문제 화면의 후속 질문, 모델이 작성한 일반 CS 답변, 근거 부족 및 오류 응답은 이 캐시에 넣지 않는다. 동시 최초 요청은 각각 모델을 호출할 수 있다.

로컬 컨트롤러에서 실제 Gemini와 키워드 검색을 사용했다. 등급·전공노트·제보의 두 번째 요청은 변경 전 각각 1,068ms, 6,917ms, 4,496ms였고 변경 후 같은 세 질문은 각 1ms 미만이었다. 인증과 횟수 제한 DB는 테스트 대역을 사용하므로 브라우저 왕복 및 홈서버 지연은 별도로 측정해야 한다. 답변 품질 검사 11문항을 함께 실행하고, 캐시 적중 시 본문과 출처가 같고 모델 호출 없이 개인 한도를 다시 적용하는지 회귀 테스트로 확인한다.

위 시간은 당시 실제 Gemini를 부르는 테스트로 잰 값이다. 자동화에서 유료 API를 부르지 않도록 그 테스트는 가짜 모델을 쓰는 `PublicGuideAnswerTest`로 바꿨다. 이 테스트는 공개 안내 자료에 필요한 문구가 있는지, 원문 인용 검증을 통과해 안내 주소가 출처로 나가는지, 근거 부족과 범위 밖 응답이 그대로 나가는지를 본다. 실제 모델의 답변 품질은 확인하지 않는다.

~~~powershell
.\gradlew.bat test --tests com.csstudy.backend.chatbot.PublicGuideAnswerTest
~~~

### 검색과 답변 경로

- 통합 검색은 PostgreSQL의 검색용 문서·기술 글에서 글자 일치 후보를 찾는다. 의미 검색이 준비되면 질문 벡터로 가까운 후보를 찾아 RRF로 순위를 합친다. 질문 벡터는 최대 500개까지 로컬에서 재사용한다. 검색 결과는 목록으로 반환한다.
- 챗봇은 별도 공개 자료 색인을 사용한다. 등록된 안내 질문과 사용자가 선택한 지원 문제의 저장 해설은 바로 반환한다. 일반 질문의 공개 안내 캐시가 비어 있으면 한글 바이그램 BM25와, 준비된 경우 Gemini 임베딩 기반 의미 검색을 수행한다. pgvector 사용 환경은 PostgreSQL의 HNSW 인덱스에서 후보를 찾고 메모리 벡터 환경은 직접 비교한다.
- RRF로 합친 서로 다른 출처 상위 5개에 공개 서비스 안내를 더해 답변 모델에 보낸다. 서버가 공개 안내를 선택한 결과나 원문 인용을 확인한 뒤 답변과 출처를 React에 반환한다. 일반 CS 지식 답변은 근거 미확인으로 표시한다.

### 113문항 검색 평가 재현

JDK 17~21로 backend 폴더에서 실행한다. 키워드 평가는 키와 DB가 필요 없다.

~~~powershell
.\gradlew.bat test --tests com.csstudy.backend.chatbot.ChatbotEvalTest
~~~

Gemini 키가 환경변수 GEMINI_API_KEY로 설정된 평가용 터미널에서 아래 명령을 실행한다. 첫 실행에서 공개 조각과 질문을 임베딩 API로 보낸다. build/chatbot-eval-cache에 완료된 벡터를 저장해 재실행 때 이어간다. 답변 생성 API는 호출하지 않는다.

~~~powershell
$env:CHATBOT_EVAL = "1"
.\gradlew.bat test --tests com.csstudy.backend.chatbot.ChatbotHybridEvalTest --rerun-tasks
~~~

보고서 위치는 backend/build/reports/chatbot-bm25.json과 chatbot-hybrid.json이다. 테스트가 건너뛰어졌다면 하이브리드 보고서와 실행 날짜를 확인한다. Windows에서 한글 작업 경로 때문에 ClassNotFoundException이 나면 다음 임시 설정으로 같은 테스트를 실행한다.

~~~powershell
$init = Join-Path $env:TEMP 'mycookie-rag-local-test.gradle'
"allprojects { buildDir = new File(System.getProperty('java.io.tmpdir'), 'cookie-rag-dev-build') }" | Set-Content $init -Encoding ascii
.\gradlew.bat -I $init test --tests com.csstudy.backend.chatbot.ChatbotHybridEvalTest --rerun-tasks
~~~

## 서버에서 확인할 항목

### 질문 임베딩 재사용 측정 (2026-12-04)

하이브리드 색인이 준비되면 질문 임베딩을 프로세스 내부 LRU에 최대 256개 보관한다. 키는 임베딩 모델·차원·문제 제목을 포함한 실제 검색 문구의 SHA-256이다. 벡터 데이터의 상한은 약 768KiB이며 JVM 객체 비용은 별도다. 검색과 답변 생성은 매 요청 다시 수행한다. 키워드 전용 검색은 캐시를 거치지 않고 임베딩 호출 실패는 저장하지 않는다. 재시작하면 비워지고 동시에 들어온 최초 요청은 각각 임베딩을 호출할 수 있다.

공개 예문 2개의 실제 Gemini 문서 벡터와 메모리 하이브리드 색인에서 같은 질문을 연속 조회했다. 최종 로컬 측정에서 첫 검색 391.51ms 중 질문 임베딩이 390.97ms, 반복 검색은 0.47ms였다. 검색 결과와 순서가 같았고 질문 임베딩 호출은 두 요청을 합해 한 번이었다. 별도 답변 생성 호출은 10.36초였다. 단일 질문의 관측값이며 운영 pgvector 쿼리, 브라우저 왕복, 전체 자료의 검색 정확도는 이 측정에 포함되지 않는다.

재현하려면 로컬 Gemini 키를 설정한 뒤 backend에서 `CHATBOT_EMBED_TIMING=1` 환경변수와 함께 `gradlew test --tests "*QueryEmbeddingCacheTest" --rerun-tasks`를 실행한다. 테스트 결과 XML의 표준 출력에서 단계별 시간을 확인할 수 있다.

### 색인 및 평가 환경

기존 PostgreSQL에 chatbot_chunks와 chatbot_quota를 만든다. 공개 자료 변경은 frontend에서 `node --import ./scripts/extensionless-loader.mjs scripts/export-chatbot.mjs`로 반영하고 생성한 public.json도 함께 커밋한다. CI의 check:chatbot-corpus가 일치 여부를 검사한다. 비공개 문제집과 개발 자료는 내보내는 대상에 추가하지 않는다.

기본 설정에서 홈서버의 GEMINI_API_KEY를 사용하며 답변 모델은 gemini-flash-lite-latest다. API 키가 있고 기능을 켰을 때만 화면에 버튼이 나타난다. 서버 시작 뒤 /api/v1/chatbot/status의 hybridReady가 true이면 두 검색을 모두 사용할 수 있다. 색인이 중단되면 키워드 검색을 유지하며, 다음 서버 시작 때 저장된 조각부터 재사용한다. 한국 날짜 기준으로 질문 시도마다 개인 한도와 전체 한도를 같은 DB 트랜잭션에서 차감한다.

스테이징에서 실제 질문, 출처, 한도 초과 응답, 색인 전후 컨테이너 메모리를 확인한다. 503 × 768 × 4바이트는 벡터 원소만 약 1.47MiB이고, JVM·문서·키워드 색인까지 포함한 메모리는 실측해야 한다.
