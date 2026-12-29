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

## 8. 학습 기록 동시 저장과 기기 간 동기화

같은 계정으로 휴대폰에서 1번, PC에서 2번을 풀었다고 가정한다. 두 기기는 각자 가진 문제집 기록을 보낸다. 서버는 같은 계정의 저장을 순서대로 처리하고, 뒤 요청이 앞 요청의 결과를 읽은 뒤 문항별로 합쳐서 **1번과 2번을 모두 남긴다.**

### 8.1 화면에서 언제 저장을 시작하나

- **연습 모드**에서는 답을 확정할 때 `Quiz.tsx`의 `onPractice`를 거쳐 `CompanyExam.tsx`의 `recordPractice(qid, correct)`가 호출된다. `qid`는 문항 ID, `correct`는 정오답이다. `recordPractice`는 해당 문항의 기록을 갱신하는 함수를 `save`에 넘긴다.
- **시험 모드**는 **제출하고 채점**을 누를 때 `finish`가 채점 결과와 응시 이력을 모아 `save`를 호출한다. 연습 모드에서도 **결과 보기**로 `finish`가 실행된다. **다음** 버튼은 문항 이동만 한다.
- `company`는 저장 대상 문제집 키다. `CompanyExam`에서는 문제집 정보 객체의 `company.key`를 `useExamProgress`에 전달한다.

### 8.2 브라우저 저장과 서버 전송 예약

`useExamProgress.ts`의 `save`는 기존 기록에 방금 푼 문항의 결과를 반영해 `next`를 만든다. `writeLocal(company, null, next)`는 `JSON.stringify`로 변환한 문제집 기록을 `localStorage`의 `exam-progress:<문제집 키>`에 쓴다. 이어서 `pushRemote(company, next)`로 서버 전송을 예약하고 화면 상태를 갱신한다.

```text
recordPractice → save → writeLocal
                     → pushRemote → enqueue → schedule
                                               ↓ 기본 1.5초
                                             flush → api.put
```

- `enqueue`는 로그인 계정과 문제집을 기준으로 최신 기록을 `pending`에 넣고 대기열을 브라우저에도 보관한다.
- `schedule`은 `setTimeout`으로 타이머를 건다. 같은 문제집을 이어서 풀어 기존 타이머가 남아 있으면 취소하고 다시 예약한다. 예를 들어 1번을 풀고 1초 뒤 2번을 풀면, 다시 1.5초를 기다린 뒤 두 문항이 들어 있는 기록을 보낸다.
- 타이머가 끝나면 `flush`를 호출한다. 같은 브라우저에서 같은 계정·문제집의 요청이 전송 중이면 앞 요청이 끝나기를 기다린다. 일시적인 실패에는 재시도하고, 재연결 등으로 대기열을 다시 처리할 수 있다.
- 실제 전송은 `sync.ts`의 `api.put(`/exam/progress/${company}`, …)`다. HTTP 본문은 `{ data: JSON.stringify(entry.data) }`이고 헤더에 로그인 토큰을 담는다.

### 8.3 URL을 받는 백엔드

`ExamController.java`에서 클래스의 `@RequestMapping("/api/v1/exam")`과 메서드의 `@PutMapping("/progress/{company}")`가 합쳐져 **`PUT /api/v1/exam/progress/{company}`**가 된다.

- `@PathVariable String company`는 URL의 문제집 키다.
- `@RequestBody Map<String, Object> body`는 요청 본문이다. `body.get("data")`로 JSON 문자열을 꺼낸다.
- `HttpServletRequest request`에는 인증 헤더 등 HTTP 요청 정보가 들어 있다. `authService.requireUser(request)`는 `currentUser(request)`의 결과에서 사용자를 꺼내고, 사용자가 없으면 인증 예외를 던진다.
- 컨트롤러는 `data`의 타입과 요청 크기를 검사하고 `progress.save(user.getId(), company, data)`를 호출한다. 세 인자는 **DB 내부 사용자 ID, 문제집 키, 이번에 받은 풀이 기록**이다. 사용자 ID는 이메일이나 닉네임과 별개다.

### 8.4 자바 락과 DB 락을 둘 다 쓰는 이유

`ExamProgressService.save`에서 자바 락을 잡고 나서 트랜잭션을 연다.

| 코드 | 역할 |
|---|---|
| `LOCKS[(int) Math.floorMod(userId, (long) LOCKS.length)]` | 사용자 ID를 0~63의 인덱스로 바꿔, 미리 만든 락 하나를 고른다. 사용자 1234는 인덱스 18이다. 같은 ID는 같은 칸을 고르고 다른 ID도 칸을 공유할 수 있다. 64는 사용자 수 제한이 아니다. |
| `lock.lock()` | 같은 JVM에서 같은 락을 이미 잡고 있으면 여기서 기다린다. 이 저장 작업의 DB 트랜잭션은 아직 열리지 않았다. |
| `transactions.execute(status -> saveLocked(...))` | 트랜잭션 안에서 저장 작업을 실행한다. 정상적으로 끝나면 커밋하고, 예외가 발생하면 롤백한다. |
| `finally { lock.unlock(); }` | 트랜잭션이 끝난 뒤 자바 락을 푼다. 저장이 실패해도 실행된다. |

`ReentrantLock`은 `Lock` 인터페이스의 구현 클래스다. 잠금 객체는 JVM 안에서 공유되고, 락의 소유자는 스레드다. JDK 내부에서는 락이 비어 있으면 상태를 원자적으로 바꿔 소유권을 얻고, 같은 스레드가 다시 잡으면 보유 횟수를 늘린다. 다른 스레드가 잡고 있으면 AQS의 대기 경로로 들어간다.

**같은 서버**에 온 요청은 38줄의 자바 락에서 먼저 대기한다. **다른 서버**로 간 요청은 각각의 자바 락을 통과할 수 있으므로, 공유 DB에서 같은 사용자 행에 락을 거는 48줄이 필요하다. DB 락은 여러 서버에 걸친 저장 순서를 보장한다. 자바 락은 같은 서버에서 대기하는 요청이 DB 커넥션을 점유하지 않도록 한다.

### 8.5 트랜잭션 안에서 실제로 저장하는 순서

1. **`users.findForUpdate(userId).orElseThrow()`**로 사용자 행을 잠그며 읽는다. `UserRepository`의 `@Query`는 조회할 사용자 행을 지정하고, `@Lock(PESSIMISTIC_WRITE)`는 쓰기 락을 지정한다. 문제집 기록 행은 첫 저장에 없을 수 있지만 사용자 행은 있다. 같은 계정이면 서로 다른 문제집을 저장해도 이 사용자 행을 공유한다.
2. **`findByUserIdAndSolvedCountIsNull(userId)`**는 풀이 수 칸이 비어 있는 예전 문제집 기록을 찾는 Spring Data JPA 파생 쿼리다. `forEach`의 `p`는 문항 한 개가 아니라 **문제집 풀이 기록 한 건**이다. `p.getData()`의 JSON에서 푼 문제 수를 세고 `p.setSolvedCount(...)`로 숫자를 별도 필드에 넣는다.
3. **`before = membership.membership(user)`**로 저장 전 등급을 구한다. 등급 계산의 `saved`는 문제집 기록의 풀이 수를 합산하고, 값이 없는 옛 기록은 JSON을 읽는다. `reported`는 브라우저 ID별 랭킹 집계 중 최댓값이다. 숫자만 보고된 집계는 문항 중복을 구분할 수 없어서 브라우저별 값을 더하지 않는다. 최종 등급 계산에는 `Math.max(saved, reported)`를 쓰고, 테스트용 고정 등급이 지정된 닉네임은 별도로 처리한다.
4. **`findByUserIdAndCompany(userId, company)`**로 해당 문제집의 기존 기록을 읽는다. 없으면 `orElseGet`에서 새 자바 객체를 만든다. **사용자 행을 잠근 뒤에 기존 기록을 읽는 순서가 중요하다.**
5. **`merge.merge(progress.getData(), data)`**로 DB 기록과 요청 기록을 합친다. 서로 다른 문항은 모두 유지하고, 같은 문항은 `at`이 더 큰 기록을 사용한다. 시각이 같으면 기존 값을 유지한다. 북마크 해제는 꺼짐 상태와 시각을 남겨 이전 기록이 되살아나는 것을 방지한다.
6. 합친 크기를 검사한 뒤 `setData`와 `setSolvedCount`로 값을 넣고 **`saveAndFlush`**로 변경 내용을 DB에 보낸다. 저장 전후 등급 정보를 알림 로직에 전달한다. 바깥 트랜잭션이 커밋하면 DB 행 락이 풀리고, 이어서 자바 락이 풀린다. 컨트롤러는 합친 기록을 응답한다.

### 8.6 다른 기기에서 언제 보이나

`useExamProgress.ts`에서 로그인, 재연결, 창 복귀 때 서버 기록을 가져오고, 화면이 보이는 동안에는 30초 주기 조회도 한다. 가져온 서버 기록과 해당 기기의 로컬 기록을 합쳐 화면에 반영한다.

### 8.7 따라가며 확인할 위치

- 브라우저 개발자 도구 **Application → Local Storage**에서 `exam-progress:` 키를 확인하고, **Network → Fetch/XHR**에서 `progress`로 필터링해 PUT 요청과 본문을 확인한다.
- IDE에서는 `CompanyExam.recordPractice → useExamProgress.save → sync.pushRemote → schedule → flush → ExamController.saveProgress → ExamProgressService.save → saveLocked → ExamProgressMerge.merge` 순서로 따라간다.
- 백엔드의 `CrossDeviceProgressTest`에는 같은 계정의 첫 저장 8건이 겹쳐도 8문항이 모두 남는지 검증하는 테스트가 있다.

[기존 발표 12쪽 설명](https://github.com/AnChanUng/mycookie/issues/1077#issuecomment-7972476634) · [기기 간 동기화 설계](https://github.com/AnChanUng/mycookie/blob/ecf9c9f109568ba4416f1973e362b797b7e34228/docs/cross-device-sync.md)
