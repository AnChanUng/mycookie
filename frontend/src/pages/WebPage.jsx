import { HubHead, HubSection } from '../components/HubList';
import { recentScore, touched } from '../bankRecords';
import { WEB_ESSENTIALS } from '../data/webEssentials';
import { WEB_NOTE_QUESTIONS } from '../data/webNoteQuestions';
import { PRACTICAL_QUESTIONS } from '../data/practicalQuestions';

// 웹 개발 첫 화면. 문제집을 한 줄씩 두고 모의고사 버튼 한 번으로 바로 푼다.
// 위에서 아래로 개념 읽기, 개념 문제, 실무형 문제 순서가 공부 순서다. 화면 문구에는 가운데점을 쓰지 않는다
const BANKS = [
  { bank: 'java', to: '/web/java', title: 'Java 핵심 문법', topics: '언어 기초, 객체, 컬렉션, 예외와 표준 API', n: 38 },
  { bank: 'spring-practice', to: '/web/spring-practice', title: 'Spring 핵심', topics: 'IoC와 DI, Boot, AOP, MVC, MyBatis, Security', n: 53 },
  { bank: 'spring', to: '/web/spring', title: 'Spring과 JPA', topics: '스프링 코어, 웹 MVC, JPA, 부트', n: 60 },
  { bank: 'ssafydb', to: '/web/db', title: 'DB와 Servlet', topics: 'SQL, 트랜잭션, 정규화, 인덱스, Servlet 생명주기', n: 30 },
  { bank: 'webnote', to: '/web/webnote', title: '웹노트 문제풀이', topics: '객관식, 단답형, 틀리면 노트로 바로 복습', n: WEB_NOTE_QUESTIONS.length, unit: '문항' },
];
const PRACTICAL = { bank: 'practical', to: '/web/practical', title: '실무형 문제', topics: '트랜잭션, JPA, 동시성, API 설계, 캐시와 메시지, 인덱스와 쿼리, 보안, 외부 연동, 배포와 운영', n: PRACTICAL_QUESTIONS.length };

const row = b => {
  const sc = recentScore(b.bank);
  return {
    key: b.bank, title: b.title, meta: `${b.n}${b.unit || '문제'}, ${b.topics}`, score: sc && `최근 ${sc.pct}점`, more: b.to,
    acts: [{ label: '모의고사', to: `${b.to}?start=exam`, title: `${b.title} 모의고사`, look: 'line' }],
  };
};

export default function WebPage() {
  const all = [...BANKS, PRACTICAL];
  const stats = [
    { value: all.length, label: '문제집' },
    { value: all.reduce((s, b) => s + b.n, 0), label: '문제' },
    { value: all.filter(b => touched(b.bank)).length, label: '풀어 본 문제집' },
  ];
  return <div className="fade-in">
    <HubHead title="웹 개발" lede="문제집을 골라 모의고사를 누르면 바로 시작해요." stats={stats} />
    <HubSection title="개념 읽기" note="먼저 읽고 이해해요" rows={[{
      key: 'essentials', title: '웹노트', meta: `${WEB_ESSENTIALS.items.length}문답, HTTP, 쿠키와 세션, CORS, 인증`,
      acts: [{ label: '읽기', to: '/web-essentials', look: 'line' }],
    }]} />
    <HubSection title="개념 문제" note="4지선다로 개념을 정확히 아는지 확인해요" rows={BANKS.map(row)} />
    <HubSection title="실무형 문제" note="실제 코드를 읽고 무엇이 문제인지 찾아요" rows={[row(PRACTICAL), { key: 'spring-written', title: 'Spring 서술형', meta: 'Spring 개념을 설명하고 항목별로 5점 만점 피드백을 받아요', acts: [{ label: '문제 풀기', to: '/web/practical/spring-written', look: 'line' }] }]} />
  </div>;
}
