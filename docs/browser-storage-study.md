# [공부] 브라우저와 웹 저장소 개념 정리

> 학습 주제: 마이쿠키의 **학습 기록 동시 저장 및 기기 간 동기화**를 이해하기 위한 브라우저 기초  
> 관련 이슈: [#1077 — 학습 기록 동시 저장](https://github.com/AnChanUng/mycookie/issues/1077#issuecomment-7972476634)

## 1. 브라우저와 웹페이지의 차이

- **브라우저(Browser)**: Chrome, Edge, Safari처럼 웹 문서를 받아 화면에 표시하고 JavaScript를 실행하는 프로그램
- **웹페이지(Web Page)**: 브라우저 안에 표시되는 개별 문서/화면. 예: 나의쿠키 문제 풀이 화면
- **웹사이트(Website)**: 여러 웹페이지와 기능을 묶은 서비스. 예: `https://mycookie.dev`
- **웹서버(Web Server)**: 브라우저의 요청을 받아 정적 파일 또는 API 응답을 제공하는 서버. 마이쿠키에서는 Nginx와 Spring Boot 등이 역할을 나눠 맡는다.

```text
[PC Chrome / 휴대폰 Safari]  ← 브라우저
            │
            ├─ React가 화면 표시, JavaScript 실행
            ├─ localStorage: 해당 브라우저에 학습 기록 저장
            │
            └─ HTTP 요청 → [Spring Boot] → [PostgreSQL]
```

**핵심:** 브라우저와 웹페이지는 다르다. 휴대폰 브라우저에 저장된 localStorage 데이터는 PC 브라우저에서 직접 읽을 수 없으므로 서버를 통한 동기화가 필요하다.

## 2. localStorage란?

`localStorage`는 브라우저의 Web Storage API가 제공하는 **키(key)-값(value) 형태의 문자열 저장소**다.

- 일반적으로 새로고침이나 브라우저 재시작 후에도 유지된다.
- 동일 **출처(Origin: 프로토콜 + 호스트 + 포트)** 의 페이지에서 접근할 수 있다.
- 서버의 PostgreSQL로 자동 저장되는 것은 아니다.
- 저장소 접근은 동기식이며, 저장 공간 부족/접근 제한 시 예외가 발생할 수 있다.
- JavaScript가 접근할 수 있으므로 민감한 인증 정보 저장에는 XSS 등 보안 위험을 고려해야 한다.

| API | 의미 | 예시 |
| --- | --- | --- |
| `setItem(key, value)` | 문자열 값 저장/수정 | `localStorage.setItem('score', '100')` |
| `getItem(key)` | 값 조회, 없으면 `null` | `localStorage.getItem('score')` |
| `removeItem(key)` | 특정 키 삭제 | `localStorage.removeItem('score')` |
| `clear()` | 현재 출처의 localStorage 전체 삭제 | `localStorage.clear()` |
| `key(index)` | 인덱스 위치의 키 조회 | `localStorage.key(0)` |

### 객체는 JSON으로 변환해야 한다

```javascript
const progress = { stats: { q1: { correct: true, at: Date.now() } } };

// 객체 → 문자열
localStorage.setItem('exam-progress:demo', JSON.stringify(progress));

// 문자열 → 객체
const raw = localStorage.getItem('exam-progress:demo');
const restored = raw ? JSON.parse(raw) : null;
```

`JSON.stringify`는 객체를 **문자열로 직렬화**, `JSON.parse`는 문자열을 **객체로 역직렬화**한다. 잘못된 JSON은 `JSON.parse`에서 예외가 날 수 있다.

## 3. 브라우저에서 사용하는 다른 저장 방식

| 종류 | 일반적인 유지 기간 | 용도 |
| --- | --- | --- |
| `localStorage` | 삭제 전까지(브라우저 정책/사용자 조치에 따라 삭제 가능) | 학습 기록, 개인 설정 |
| `sessionStorage` | 탭의 페이지 세션 동안 | 탭별 임시 데이터 |
| Cookie | 세션 또는 설정한 만료 시간 | 서버 인증 세션, 설정 |
| IndexedDB | 명시적 삭제 전까지(브라우저 정책에 따름) | 비교적 큰 구조화 데이터 |
| React `useState` | 컴포넌트 상태가 유지되는 동안 | 현재 화면에 표시할 데이터 |

**React state는 브라우저의 영속 저장소가 아니다.** `setState`는 화면 상태를 갱신하고, `writeLocal`은 저장소에 기록을 남긴다.

## 4. 마이쿠키의 readLocal / writeLocal

실제 코드: [frontend/src/hooks/useExamProgress.ts](../frontend/src/hooks/useExamProgress.ts)

```typescript
// 마이쿠키에서 정의한 키 생성 함수
const localKey = (company: string, userId: string | null) =>
  userId ? `exam-progress:${company}:${userId}` : `exam-progress:${company}`;

function readLocal(company: string, userId: string | null): ProgressData {
  try {
    const raw = localStorage.getItem(localKey(company, userId));
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : { ...EMPTY };
  } catch {
    return { ...EMPTY };
  }
}

function writeLocal(company: string, userId: string | null, data: ProgressRecord): boolean {
  try {
    localStorage.setItem(localKey(company, userId), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
```

- `readLocal`: 해당 문제집의 **기존 기록을 읽는다**. 없거나 접근/파싱 실패 시 기본값을 반환한다.
- `writeLocal`: 학습 기록을 **브라우저에 즉시 저장한다**. 성공 여부를 boolean으로 반환한다.
- 이 함수들은 브라우저 기본 API가 아니라, **마이쿠키에서 만든 함수**다.
- 위 키에서 `company`는 문제집 식별자다. 현재 `save`에서는 `userId=null`을 넣어 `exam-progress:${company}` 형태를 사용한다.

## 5. 연습 문제 풀이 이후 흐름

실제 코드:
- [useExamProgress.ts](../frontend/src/hooks/useExamProgress.ts): `save`, `readLocal`, `writeLocal`
- [sync.ts](../frontend/src/sync.ts): `pushRemote`, `enqueue`, `schedule`, `flush`
- [ExamProgressService.java](../backend/src/main/java/com/csstudy/backend/service/ExamProgressService.java): 서버 저장 및 동시성 제어

```mermaid
sequenceDiagram
    participant Q as 연습 문제 화면
    participant B as React 상태
    participant L as localStorage
    participant T as 전송 대기열/타이머
    participant S as Spring Boot
    participant D as PostgreSQL

    Q->>B: 답 확정 → recordPractice → save
    B->>L: readLocal 기존 기록 읽기
    B->>B: mergeProgress 및 최신 결과 생성
    B->>L: writeLocal 즉시 저장
    B->>T: pushRemote → enqueue
    Note over T: 같은 계정·문제집의 대기 기록 갱신
    T->>T: schedule (기본 1.5초)
    Note over T: 그 사이 또 풀면 이전 타이머 취소 후 재예약
    T->>S: flush → PUT /api/v1/exam/progress/{company}
    S->>D: 사용자 행 잠금 → 기존 기록 읽기
    S->>D: 문항별 병합 후 저장 · 커밋
    D-->>S: 완료
    S-->>T: 응답
```

### 브라우저가 서버 전송을 예약하는 코드

```typescript
// sync.ts의 핵심 흐름
export function pushRemote(company: string, data: ProgressRecord, delay = 1500): void {
  const queued = enqueue(company, data);
  if (queued) schedule(queued.key, delay);
}

function schedule(key: string, delay: number): void {
  clearTimeout(timers.get(key));
  const timer = setTimeout(() => {
    timers.delete(key);
    const entry = pending.get(key);
    if (entry && isCurrent(entry.user)) void flush(entry.company, entry.user);
  }, delay);
  timers.set(key, timer);
}
```

- `enqueue`: 로그인 계정과 문제집을 기준으로 최신 전송 대기 데이터를 관리하고, 대기 기록을 localStorage에도 보존한다.
- `schedule`: `setTimeout`으로 실제 전송을 **예약**한다. 빠르게 연속 풀이하면 타이머를 다시 시작하므로 요청을 줄이는 **디바운싱(debouncing)** 패턴이다.
- `flush`: 실제 HTTP `PUT` 요청을 보낸다. 같은 브라우저의 동일 키 요청이 진행 중이면 기다리고, 일시적 오류에서는 재시도를 예약한다.

**중요:** `writeLocal` 성공 ≠ 서버 DB 저장 완료. `pushRemote` 호출 ≠ 즉시 HTTP 전송. 별도 기기의 요청은 서버에서 잠금과 병합 규칙으로 처리한다.

## 6. 직접 확인하는 방법

1. **동일 계정으로 로그인**하고 연습 모드에서 문제의 답을 확정한다.
2. Chrome 개발자 도구 `F12 → Application → Local Storage → https://mycookie.dev`에서 `exam-progress:`로 시작하는 키가 갱신되는지 확인한다.
3. `F12 → Network → Fetch/XHR`에서 `progress`로 필터링해 약 1.5초 이후 발생한 `PUT` 요청과 Payload를 확인한다.
4. IDE에서 `sync.ts`의 `schedule`(`setTimeout`)과 `flush`(`api.put`)에 중단점을 걸어 호출 순서를 추적한다.
5. PC와 휴대폰에서 서로 다른 문제를 푼 뒤, 서버 동기화 후 두 문제의 기록이 모두 남는지 확인한다.

## 7. 다음 공부

- [ ] JavaScript Event Loop와 `setTimeout`
- [ ] `Promise` 및 `async/await`
- [ ] HTTP `PUT`과 요청 중복/재시도
- [ ] 서버의 트랜잭션·행 잠금·문항별 병합
- [ ] 두 기기에서 동시 저장 시 데이터 유실 여부 테스트

---

### 한 줄 요약
**브라우저는 웹페이지를 실행하는 프로그램이고, localStorage는 그 브라우저의 저장 공간이다. 마이쿠키는 기록을 로컬에 먼저 저장한 뒤 서버 전송을 예약하고, 서버에서 기기별 기록을 안전하게 병합한다.**
