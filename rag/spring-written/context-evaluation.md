# Spring 서술형 2·3단계 비교

#732 기준 채점기와 문맥 개선판을 동일한 답안으로 비교했다. 335137c에 기대 항목을 고정했고 1a07f0d까지 규칙을 수정한 뒤 새 세트의 집계를 열었다. 외부 모델 호출은 없다. 기존 100개는 규칙 개선에 활용했다. 새 100개는 같은 작성자가 만든 별도 합성 사례이며 학생 답안으로 검증한 결과는 아니다. 두 세트는 각각 생성자 주입 50개와 빈 스코프 50개로 구성한다.

| 세트 | 총점 일치 | 평균 절대 오차 | 항목 일치 | 오가점 | 누락 |
|---|---|---|---|---|---|
| 개발 전 | 66/100 | 0.38 | 462/500 | 11/272 | 27/228 |
| 개발 후 | 96/100 | 0.04 | 496/500 | 1/272 | 3/228 |
| 독립 전 | 46/100 | 0.54 | 446/500 | 23/290 | 31/210 |
| 독립 후 | 90/100 | 0.10 | 490/500 | 0/290 | 10/210 |

표의 분모는 각각 기대 0점과 기대 1점 항목 수다.

## 바뀐 판단과 한계

간접 부정 또는 항목별 반대 주장과 충돌하는 가점은 보류한다. 명시적 정정은 직전 문장 후보를 제거한다. 지시 표현이 있는 문장은 앞 문장과 함께 원문 그대로 인용할 수 있다. 별도 보류 상태 없이 0점으로 표시한다. 부정의 범위를 문장 단위로 보는 만큼 복합문에서는 맞는 절까지 누락될 수 있다.

독립 세트 두 문항 모두 45/50이다. 생성자 주입은 필수 의존성 누락 3회, 생성자 전달과 대역 각 1회 누락했다. 빈 스코프는 필요 시 조회 2회, 싱글톤 단위·프로토타입 생성·재사용 각 1회 누락했다. 예를 들어 ‘필수 인자가 빠진 경우다. 이때 컴파일 오류가 생긴다’는 두 번째 문장에 실패 단서가 있으나 원래 필수 표현 목록의 ‘빠지’와 ‘빠진’ 차이가 남는다. 개발 세트 5번은 뒷절에서 서버 실행이 필요하다고 한 정정을 놓쳐 가점했다. 새 세트를 재조정에 쓰면 그 이후에는 별도 평가셋이 필요하다.

## 재현

backend에서 Gradle 래퍼로 test --tests '*SpringWritten*Test' --tests '*ArchitecturePracticeWebTest'를 실행한다. 평가 파일 각 행은 문항 ID, 문항 내 순번, 기대 항목 번호 문자열(0은 공집합), 답안 순이다. build/reports/spring-written의 development.json과 independent.json에서 각 행의 expected와 actual을 대조한다. 335137c에 평가 테스트 파일만 복사해 compareFrozenAnswers를 실행하면 기준선을 재현할 수 있다. 아래 표는 문항별 순번을 사용한다.

| 세트 | 문항 | 번호 | 기대 항목 | 이전 | 이후 |
|---|---|---|---|---|---|
|development|di|2|–|1|–|
|development|di|3|–|3|–|
|development|di|4|–|4|–|
|development|di|5|–|5|5|
|development|di|6|–|1|–|
|development|di|7|–|2|–|
|development|di|10|2|–|–|
|development|di|11|3|–|3|
|development|di|12|4|–|4|
|development|di|13|5|–|5|
|development|di|14|1|–|1|
|development|di|19|12|2|12|
|development|di|27|35|5|35|
|development|di|32|134|34|134|
|development|di|33|135|35|135|
|development|di|35|234|24|234|
|development|di|40|1235|235|1235|
|development|di|41|1245|245|1245|
|development|di|47|12345|145|1345|
|development|di|49|12345|24|12345|
|development|scope|2|–|1|–|
|development|scope|3|–|2|–|
|development|scope|4|–|3|–|
|development|scope|5|–|4|–|
|development|scope|6|–|5|–|
|development|scope|11|3|–|3|
|development|scope|12|4|–|4|
|development|scope|13|5|–|5|
|development|scope|17|4|–|4|
|development|scope|19|12|2|2|
|development|scope|26|34|4|34|
|development|scope|43|2345|345|2345|
|development|scope|47|12345|135|12345|
|development|scope|49|12345|1245|12345|
|independent|di|1|–|1|–|
|independent|di|2|–|2|–|
|independent|di|3|–|3|–|
|independent|di|4|–|4|–|
|independent|di|5|–|5|–|
|independent|di|6|–|1|–|
|independent|di|7|–|3|–|
|independent|di|8|–|5|–|
|independent|di|9|–|4|–|
|independent|di|10|–|2|–|
|independent|di|11|1|–|1|
|independent|di|13|2|–|–|
|independent|di|14|2|–|–|
|independent|di|15|3|–|3|
|independent|di|16|3|–|3|
|independent|di|17|4|–|–|
|independent|di|18|4|–|4|
|independent|di|19|5|–|5|
|independent|di|20|5|–|5|
|independent|di|21|12|2|2|
|independent|di|22|13|3|13|
|independent|di|23|14|4|14|
|independent|di|24|15|135|15|
|independent|di|27|25|245|25|
|independent|di|28|34|4|34|
|independent|di|29|35|3|35|
|independent|di|31|123|23|123|
|independent|di|32|124|1245|124|
|independent|di|34|134|34|134|
|independent|di|40|345|45|345|
|independent|di|42|1235|235|1235|
|independent|di|46|12345|2345|12345|
|independent|di|48|12345|1345|1345|
|independent|di|49|12345|1245|12345|
|independent|scope|1|–|1|–|
|independent|scope|2|–|2|–|
|independent|scope|3|–|3|–|
|independent|scope|4|–|4|–|
|independent|scope|5|–|5|–|
|independent|scope|6|–|4|–|
|independent|scope|7|–|2|–|
|independent|scope|8|–|3|–|
|independent|scope|9|–|1|–|
|independent|scope|11|1|–|–|
|independent|scope|13|2|–|2|
|independent|scope|15|3|–|3|
|independent|scope|17|4|–|–|
|independent|scope|18|4|–|4|
|independent|scope|19|5|–|–|
|independent|scope|20|5|–|5|
|independent|scope|26|24|234|24|
|independent|scope|32|124|14|14|
|independent|scope|45|2345|234|234|
|independent|scope|49|12345|1345|12345|
