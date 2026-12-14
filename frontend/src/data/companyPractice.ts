// 기업별 면접에서 사용할 기술 개념과 상황형 질문. 특정 지원자의 답변이나 경험은 넣지 않는다.
// 실제 수행 여부를 전제하지 않는 질문이며, 공식 레퍼런스 링크를 답변 근거로 둔다.
const S3 = 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html';
const S3_OBJECT = 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html';
const S3_INTEGRITY = 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity-upload.html';
const ODBC = 'https://learn.microsoft.com/en-us/sql/odbc/reference/odbc-programmer-s-reference';
const DSN = 'https://learn.microsoft.com/en-us/troubleshoot/sql/connect/odbc-tool-displays-32-bit-64-bit';
const TYPES = 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf#page=45';
const HTTP = 'https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2';

const question = (d, q, a, source) => ({ d, q, a, tip: source ? '참고: ' + source : '' });
// 표현이 달라도 같은 개념·상황을 묻는 경우 실전 보기에서만 접는다.
// 전체 보기와 학습 기록의 기존 질문 ID는 그대로 유지한다.
export const QUESTION_ALIASES = [
  [/Bucket과 Object Key/i, /Bucket.*Object.*Key/i],
  [/RDBMS 적재와 S3 적재/i, /RDBMS.*S3.*적재/i],
  [/100GB.*20GB/i, /100GB.*20GB/i],
  [/적재 결과가 원본과 일치/i, /원본과 같은지/],
  [/32bit와 64bit System DSN/i, /32bit와 64bit DSN/i],
  [/ODBC와 JDBC의 차이/i, /ODBC와 JDBC.*다른/i],
  [/long 자료형이 항상 같은 크기/i, /long 크기가 왜/i],
];
export const TARGETED_FOLLOWUPS = [
  {
    id: 'object-storage', match: /\bS3\b/i,
    questions: [
      question(1, 'AWS S3란 무엇인가요?', 'S3는 객체 스토리지입니다. 일반적인 버킷 안에서 객체를 키로 식별하고 HTTP API로 저장·조회합니다.', S3_OBJECT),
      question(1, 'Bucket과 Object Key는 무엇인가요?', '버킷은 객체를 담는 논리적 공간이며 객체 키는 버킷 안에서 객체를 식별하는 이름입니다. 일반 버킷의 슬래시는 폴더처럼 보이지만 키의 일부입니다.', S3_OBJECT),
      question(1, 'Multipart Upload란 무엇인가요?', '하나의 객체를 여러 Part로 나누어 업로드하고 마지막에 완료 API로 합치는 방식입니다. 실패한 Part를 다시 전송할 수 있고 병렬 업로드도 가능합니다.', S3),
      question(2, 'RDBMS 적재와 S3 적재는 어떻게 다른가요?', 'RDBMS는 스키마가 있는 테이블에 레코드를 저장하며 트랜잭션을 사용할 수 있습니다. S3는 데이터를 파일 등 객체로 직렬화해 업로드하며 일반 객체를 행 단위로 수정하지 않습니다.', S3_OBJECT),
      question(3, '100GB 업로드 중 20GB 지점에서 네트워크가 끊기면 어떻게 대응하겠습니까?', 'Multipart Upload라면 성공한 Part를 다시 보낼 필요가 없습니다. Upload ID와 Part 번호를 관리하고 실패한 Part를 재시도합니다. S3가 애플리케이션의 재시작을 자동으로 복구하는 것은 아닙니다.', S3),
      question(3, '프로세스 자체가 종료된 경우 업로드를 어떻게 복구하겠습니까?', 'Upload ID, 원본, Part 번호와 성공한 Part의 ETag를 별도로 기록합니다. ListParts는 서버 상태를 대조하는 데 사용하고, 기록한 Part 정보를 바탕으로 완료 API를 호출합니다. 재전송 가능한 원본이 필요하며 포기할 경우 중단 API로 정리합니다.', S3),
      question(3, '적재 결과가 원본과 일치하는지 어떻게 확인하겠습니까?', '전송 무결성은 체크섬으로, 데이터 정합성은 레코드 수와 키별 검증 등으로 구분해 확인합니다. Multipart ETag를 전체 객체의 MD5로 단정하지 않습니다.', S3_INTEGRITY),
    ],
  },
  {
    id: 'database-connectivity', match: /ODBC|\bDSN\b/i,
    questions: [
      question(1, 'ODBC란 무엇인가요?', 'ODBC는 Open Database Connectivity의 약자로, 애플리케이션이 표준 API와 드라이버를 거쳐 다양한 DBMS에 접근하도록 돕습니다.', ODBC),
      question(1, 'ODBC와 JDBC의 차이는 무엇인가요?', '두 인터페이스 모두 DB 접근을 표준화합니다. ODBC는 네이티브 API와 드라이버 환경을 주로 쓰고 JDBC는 Java API를 제공합니다. 순수 Java JDBC 드라이버는 프로세스와 네이티브 DLL의 비트 일치에 직접 의존하지 않습니다.', ODBC),
      question(1, 'ODBC Driver Manager는 어떤 역할을 하나요?', '애플리케이션과 DBMS 드라이버 사이에서 드라이버를 선택하고 로드하며 ODBC 함수 호출을 전달합니다.', ODBC),
      question(2, '32bit와 64bit System DSN을 왜 분리하나요?', 'Windows에서 프로세스와 로딩할 네이티브 드라이버의 비트가 맞아야 합니다. System DSN은 레지스트리 리다이렉션으로 분리되지만 User DSN은 공유되어 양쪽 관리자에 표시될 수 있습니다.', DSN),
      question(3, '동일한 DSN 이름이 여러 곳에 존재하면 어떻게 원인을 확인하겠습니까?', '실행 계정과 프로세스의 비트, 실제 선택한 드라이버 및 DSN의 저장 위치를 먼저 확인합니다. DSN이 보인다는 것과 해당 드라이버를 로딩할 수 있다는 것은 다릅니다. 실제 연결 결과로 검증합니다.', DSN),
    ],
  },
  {
    id: 'binary-data', match: /TIMESTAMP|자료형|타임스탬프/i,
    questions: [
      question(1, '직렬화와 역직렬화란 무엇인가요?', '객체나 자료구조를 저장 또는 전송할 수 있는 표현으로 변환하는 것이 직렬화, 그 표현을 다시 데이터나 객체로 복원하는 것이 역직렬화입니다. 텍스트 형식도 가능합니다.', ''),
      question(1, 'C/C++의 long 자료형이 항상 같은 크기인가요?', '아닙니다. 표준은 최소 표현 범위를 정하며 실제 크기는 구현과 ABI에 따라 다릅니다. sizeof로 확인하고 외부 데이터 형식에는 필요한 폭을 명시합니다.', TYPES),
      question(3, '플랫폼 간 자료형 오류를 어떻게 재현하고 검증하겠습니까?', '실제 빌드 모드에서 sizeof와 필드 오프셋을 비교하고, 경계값과 초 이하 정밀도를 포함한 동일 입력을 각 환경에서 처리해 결과를 비교합니다.', TYPES),
    ],
  },
  {
    id: 'batch-recovery', match: /ETL|데이터 정합성/i,
    questions: [
      question(1, '멱등성이란 무엇인가요?', '같은 요청을 반복해도 의도한 결과가 한 번 수행한 것과 같은 성질입니다. 응답까지 같아야 한다는 뜻은 아니며 재시도 중 중복 거래나 중복 적재를 방지하는 데 중요합니다.', HTTP),
      question(2, '레코드 단위 적재와 대량 적재는 어떻게 다른가요?', '레코드는 테이블의 한 행입니다. 한 행씩 개별 요청하기보다 여러 행을 묶거나 DBMS의 대량 적재 기능을 사용하면 요청과 처리 오버헤드를 줄일 수 있습니다. 실제 성능은 트랜잭션 범위와 인덱스 등에도 영향을 받습니다.', ''),
      question(3, '배치를 재실행할 때 중복 적재는 어떻게 막겠습니까?', '배치 또는 레코드의 고유 키와 처리 상태를 기록하고 재시도 시 이미 처리한 범위를 확인합니다. 대상 제약조건, 조건부 쓰기 또는 트랜잭션으로 중복을 방지하고 결과 건수와 키를 검증합니다.', ''),
    ],
  },
];

// 기존 기본 카드 중 이미 제출 서류 질문이 같은 주제를 묻는 경우에만 실전 목록에서 대표 질문을 접는다.
// 모든 질문 보기를 선택하면 기존 카드와 학습 기록에 그대로 접근할 수 있다.
const OVERLAP = [
  [/암호화/, /암호화/],
  [/세마포어/, /세마포어/],
  [/환경 재현/, /Docker|환경.*표준화|환경 재현/i],
  [/CI\/CD/, /PR 위험도|CI\/CD/i],
];
export function focusCompanyCards(cards, showAll = false, reviewFocus) {
  if (showAll) return cards;
  if (reviewFocus && Array.isArray(reviewFocus.hiddenCards) && Array.isArray(reviewFocus.hiddenQuestions)) {
    const hiddenCards = new Set(reviewFocus.hiddenCards);
    const hiddenQuestions = new Set(reviewFocus.hiddenQuestions);
    return cards.filter(card => !hiddenCards.has(card.id)).map(card => ({
      ...card,
      followups: card.followups.filter(f => !hiddenQuestions.has(f.id) && !f.duplicate),
    }));
  }
  const submitted = cards.filter(c => !c.builtin);
  const focused = cards.filter(c => !c.builtin || !OVERLAP.some(([builtin, actual]) =>
    builtin.test(c.topic) && submitted.some(s => actual.test(s.topic))));
  return focused.map(card => !card.builtin ? card : ({
    ...card,
    // 개념 사전형 질문은 공통 학습에 어울린다. 기존 질문은 전체 보기에서 복원된다.
    followups: card.followups.filter(f => f.depth !== 1),
  }));
}
