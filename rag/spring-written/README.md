# Spring 서술형 연습 1판

웹 개발 → 실무형 문제 → Spring 서술형에서 연습한다. 아키텍처 문항과 제출 기록 코드는 보관하며 이전 웹 주소는 웹 개발 화면으로 돌려보낸다. Spring 답안은 해당 요청에서만 처리한다. 성적, 포인트, 제출 이력에 기록하지 않는다.

## 출제와 배점

Spring 6 기준이다. 프로젝트의 Spring 객관식은 content/spring 이론 노트와 면접 빈출 주제로 자체 제작했다(frontend/src/data/springQuestions.js 첫 주석, 최초 커밋 3140bda). 웹노트 문제는 frontend/src/data/webNoteQuestions.js에 추가됐다(934140d). 문항마다 객관식 해설, 웹노트, 공식 원문의 개념을 대조하고 새 질문을 작성했다.

| 문항 | 근거 | 각 1점, 총 5점 |
| --- | --- | --- |
| 생성자로 저장소를 받는 이유 | 웹노트 spring-di, 객관식 c02, content/spring/15-dependency-injection.md, [Spring 6.2 생성자 주입](https://github.com/spring-projects/spring-framework/blob/v6.2.0/framework-docs/modules/ROOT/pages/core/beans/dependencies/factory-collaborators.adoc) | 생성자 인자로 전달, 필수 의존성 누락 방지, final로 참조 재할당 방지, 테스트 대역 주입, 컨테이너 없이 테스트 |
| 싱글톤 서비스가 받는 프로토타입 빈 | 웹노트 thread-safety, 객관식 c04, content/spring/20-spring-container.md, [Spring 6.2 빈 스코프](https://github.com/spring-projects/spring-framework/blob/v6.2.0/framework-docs/modules/ROOT/pages/core/beans/factory-scopes.adoc) | 컨테이너와 빈 정의별 싱글톤 공유, 조회마다 새 프로토타입, A 생성 시 한 번 주입, 같은 B 재사용, 필요할 때 다시 조회 |

## 채점

backend/src/main/resources/spring-written/questions.json이 문항과 기준의 원본이다. 각 항목은 설명, 대표 근거 문장, 같은 문장에 필요한 표현 묶음, 배제할 표현으로 구성한다. 한 항목은 최대 1점이다. Spring 서버가 학생 답안을 문장으로 나누고 해당 기준의 조건을 만족하는 문장에서 대표 근거와 가장 가까운 원문을 찾는다. 문자 두 개씩의 빈도를 256칸에 해싱하고 정규화한 벡터의 내적으로 유사도를 구한다. UI에 항목별 점수와 실제 답안의 근거를 돌려준다. 문장 검색과 고정 규칙이므로 Gemini와 임베딩 API 호출은 모두 0회다. 유사도는 가점 근거 선택에 쓰며 학습된 의미 이해 모델은 없다.

## 실험 결과

합성 답안 총점이 미리 부여한 기대 점수와 정확히 같은지 비교했다. 최초 구현은 기본 19/20, 경계 8/16이었다. 부정 표현과 단어 나열을 보완했다. 최종 기본 20/20, 다시 본 경계 13/16, 별도 새 답안 14/16(87.5%, 평균 절대오차 0.125점)이었다. 새 답안에서 두 건 모두 기대 1점이 0점이 됐다. 예를 들어 컨테이너에서 그때그때 찾아야 한다는 설명과 ‘원형 빈’이라는 표현을 놓쳤다. 표본에 0~2점 답안이 많다. 동일 작성자가 만든 소규모 합성 평가이며 학생 답안 정확도와 항목별 일치율은 별도 검증이 필요하다.

## 재현

backend에서 Gradle test --tests '*SpringWrittenPracticeTest'를 실행하면 build/reports/spring-written에 평가 결과와 실제 기준 벡터가 생긴다. 웹 API 정상 제출, 공백 거절, 없는 문항 처리도 검사한다.

로컬 PostgreSQL 18에는 vector 확장이 없어 별도 임시 디렉터리에 npm install --no-save @electric-sql/pglite@0.2.17로 테스트 도구를 설치했다. PGLITE_PACKAGE_JSON 환경변수를 해당 디렉터리의 package.json 절대 경로로 지정하고 저장소 루트에서 node rag/spring-written/check-vector.mjs를 실행한다. 내장 PostgreSQL에서 실제 vector 확장을 활성화하고 10개 기준 벡터를 vector(256)에 넣은 후 같은 문항 안에서 코사인 거리로 원래 항목 10개를 모두 되찾는지 확인한다. 이 검사는 저장 형식과 검색 연산을 확인한다. 웹 채점은 작은 기준표를 메모리에서 검색하며 운영 DB 확장·스키마 변경은 없다.
