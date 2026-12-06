import { BankHeader, BankTable, ContinueStrip } from '../components/BankTable';
import { touched } from '../bankRecords';
import { WEB_ESSENTIALS } from '../data/webEssentials';
import { WEB_NOTE_QUESTIONS } from '../data/webNoteQuestions';
import { PRACTICAL_QUESTIONS } from '../data/practicalQuestions';

// 웹 개발 첫 화면. 문제집을 시험 목록처럼 한 줄씩 두고 줄마다 바로 시작한다.
// 위에서 아래로 개념 읽기, 개념 문제, 실무형 문제 순서가 공부 순서다. 화면 문구에는 가운데점을 쓰지 않는다
const GROUPS = [
  {
    title: '개념 읽기',
    note: '먼저 읽고 이해해요',
    rows: [
      { key: 'essentials', title: '웹노트', topics: ['HTTP', '쿠키와 세션', 'CORS', '인증'], count: `${WEB_ESSENTIALS.items.length}문답`,
        actions: [{ label: '읽기', to: '/web-essentials' }] },
    ],
  },
  {
    title: '개념 문제',
    note: '4지선다로 개념을 정확히 아는지 확인해요',
    rows: [
      { bank: 'java', to: '/web/java', title: 'Java 핵심 문법', topics: ['언어 기초', '객체', '컬렉션', '예외와 표준 API'], count: '38문제', n: 38 },
      { bank: 'spring-practice', to: '/web/spring-practice', title: 'Spring 핵심', topics: ['IoC와 DI', 'Boot', 'AOP', 'MVC', 'MyBatis', 'Security'], count: '53문제', n: 53 },
      { bank: 'spring', to: '/web/spring', title: 'Spring과 JPA', topics: ['스프링 코어', '웹 MVC', 'JPA', '부트'], count: '60문제', n: 60 },
      { bank: 'ssafydb', to: '/ssafy/ssafydb', title: 'DB와 Servlet', topics: ['SQL', '트랜잭션', '정규화', '인덱스', 'Servlet 생명주기'], count: '30문제', n: 30 },
      { bank: 'webnote', to: '/web/webnote', title: '웹노트 문제풀이', topics: ['객관식', '단답형', '틀리면 노트로 바로 복습'], count: `${WEB_NOTE_QUESTIONS.length}문항`, n: WEB_NOTE_QUESTIONS.length },
    ],
  },
  {
    title: '실무형 문제',
    note: '실제 코드를 읽고 무엇이 문제인지 찾아요',
    rows: [
      { bank: 'practical', to: '/web/practical', title: '실무형 문제', topics: ['트랜잭션', 'JPA', '동시성', 'API 설계', '캐시와 메시지', '인덱스와 쿼리', '보안', '외부 연동', '배포와 운영'],
        count: `${PRACTICAL_QUESTIONS.length}문제`, n: PRACTICAL_QUESTIONS.length },
    ],
  },
];

const BANKS = GROUPS.flatMap(g => g.rows).filter(r => r.bank);

export default function WebPage() {
  const stats = [
    { value: BANKS.length, label: '문제집' },
    { value: BANKS.reduce((s, r) => s + r.n, 0), label: '문제' },
    { value: BANKS.filter(r => touched(r.bank)).length, label: '풀어 본 문제집' },
  ];
  return <div className="fade-in">
    <BankHeader tone="var(--tone-web)" eyebrow="웹 개발" title="웹 개발 문제집" stats={stats} />
    <ContinueStrip within={['/web/', '/ssafy/ssafydb']} />
    <BankTable groups={GROUPS} />
  </div>;
}
