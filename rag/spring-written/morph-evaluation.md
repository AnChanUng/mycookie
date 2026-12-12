# Spring 서술형 한국어 처리 비교

평가 답안은 7df8e78에서 먼저 고정했다. 개발·독립·활용 세트는 각 100개다. 활용 세트는 띄어쓰기, 어미, 부정문을 의도적으로 많이 넣었다. 전체 결과는 실제 학생 분포를 추정하는 값이 아니다.

## 초기 비교 (6b32ef8)

| 방식 | 개발 | 독립 | 활용 | 300개 총점 일치 | 활용 오가점 / 누락 | p95 | GC 요청 후 힙 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 원문 | 96 | 90 | 49 | 235 | 2 / 49 | 410µs | 3230 KiB |
| 자체 정규화 | 96 | 91 | 88 | 275 | 2 / 10 | 422µs | 3236 KiB |
| 공통 띄어쓰기 + Nori 어간 보강 | 96 | 92 | 86 | 274 | 3 / 11 | 621µs | 17199 KiB |

Nori는 KoreanAnalyzer가 출력한 두 글자 이상의 새 토큰을 검사 문자열 뒤에 붙였다. 부정문을 보존하기 위해 원문을 남겼다. 다른 Nori 활용 방식까지 일반화할 수 없다. 한 건 차이로 정확도 우위를 단정하기 어렵다. 의존성이 없고 힙 점유가 작으며 활용 세트에서 오가점이 적었던 자체 정규화를 선택했다.

## 보완 후 재시험

공통 기준표에 넣지 않는다는 부정 표현과 ‘나오는 것은 아니다’ 등을 반영했다. 실제 제출 원문과 근거 인용은 유지하고 검사 문자열만 정규화한다. 추가 서버나 런타임 분석기 설치는 필요 없다.

| 최종 방식 | 개발 | 독립 | 활용 | 합계 | p95 | 힙 |
|---|---:|---:|---:|---:|---:|---:|
| 정규화 끔 | 96 | 90 | 57 | 243 | 344µs | 3229 KiB |
| 자체 정규화 | 96 | 91 | 98 | 285 | 479µs | 3250 KiB |
| Nori 보강 | 96 | 92 | 94 | 282 | 660µs | 17201 KiB |

자체 방식에서 전체 1500개 항목 중 오가점 1개와 누락 14개가 남았다. 활용 세트는 보완에 재사용했다. 미인정 두 건은 scope 25번(빈 팩토리와 새 객체 사이에 호출 시점이 들어감), 50번(이중 부정)이다. 새 표현에 대한 일반화는 별도 평가가 필요하다.

## 재현

Windows JDK 21에서 backend/build/morph 폴더에 Maven Central의 org.apache.lucene 그룹 lucene-core, lucene-analysis-common, lucene-analysis-nori 각 9.12.1 jar를 준비한다. backend에서 gradlew.bat test로 Jackson 의존성을 확보한다. 저장소 루트 PowerShell에서 다음을 실행한다. 원문 모드는 같은 공통 엔진에서 정규화 함수만 항등 함수로 바꾼 것이다.

```powershell
Set-Location backend
$bin="$env:USERPROFILE/.jdks/openjdk-21.0.2/bin"
$lib="$env:USERPROFILE/.gradle/caches/modules-2/files-2.1/com.fasterxml.jackson.core"
$jars=Get-ChildItem $lib -Recurse -Filter '*.jar' | Where-Object {$_.Name -notmatch 'sources|javadoc'}
$cp="build/morph;build/morph/*;"+($jars.FullName -join ';')
$src="src/main/java/com/csstudy/backend/practice"
& "$bin/javac.exe" -encoding UTF-8 -cp $cp -d build/morph "$src/SpringWrittenGrader.java" "$src/SpringWrittenRubrics.java" "$src/KoreanAnswerNormalizer.java" ../rag/spring-written/MorphBenchmark.java
if($LASTEXITCODE -ne 0){exit 1}
foreach($mode in 'base','local','nori'){
& "$bin/java.exe" -Xms32m -Xmx192m -cp $cp com.csstudy.backend.practice.MorphBenchmark $mode
if($LASTEXITCODE -ne 0){exit 1}
}
```

각 JVM에서 300개씩 3회 예열하고 5회 측정한다. build/morph 아래 모드별 txt 파일은 개발, 독립, 활용 순서로 기대 항목/실제 항목을 기록한다. 슬래시 양쪽의 길이가 같으면 총점이 같다. 측정 범위는 로컬 채점 메서드와 JVM 사용 힙이다. HTTP, 홈서버 RSS, 시작 비용은 포함하지 않는다.
