import { BACKEND_TOPICS } from './backendQuestions';
import { TECH_GROUPS, categoryName, practiceCards, topicCards } from './interviewHub';
import { TECH_STUDY, techStudyCards } from './techStudy';

// 기술 공부 화면의 카드. 백엔드 신입 기본 질문(backendQuestions.ts, 면접 준비 화면과 같은 자료)과
// 마이쿠키에서 한 일(techStudy.ts)을 같은 분야로 묶는다. 질문을 복사하지 않아 한쪽만 고쳐지는 일이 없다
export const STUDY_GROUPS = [...TECH_GROUPS, { id: 'frontend', name: '프런트엔드', categories: ['frontend'] }];
// 목록도 왼쪽 메뉴와 같은 순서로 보인다
export const STUDY_CATEGORIES = STUDY_GROUPS.flatMap(g => g.categories).map(id => ({ id, name: id === 'frontend' ? '프런트엔드' : categoryName(id) }));

// 마이쿠키 질문 묶음이 들어갈 분야. 묶음과 다른 분야에 둘 질문만 ITEM_PLACE에 따로 적는다
const PLACE = {
  spring: 'spring', api: 'web', db: 'db', sql: 'db', 'redis-kafka': 'cache', realtime: 'web', security: 'security', 'search-ai': 'ai',
  infra: 'infra', frontend: 'frontend', quality: 'testing', web: 'spring', java: 'java', network: 'network', integration: 'web', linux: 'ops',
};
export const ITEM_PLACE = {
  'spring-lazy': 'jpa', 'spring-osiv': 'jpa', 'spring-java-version': 'java',
  'kafka-why': 'messaging', 'kafka-failure': 'messaging', 'realtime-backpressure': 'ops',
  'ai-search': 'db', 'infra-outage': 'ops', 'infra-memory': 'ops', 'infra-backup': 'ops', 'infra-monitoring': 'ops',
  'quality-load': 'ops', 'quality-git': 'infra', 'quality-fallback': 'design',
  'network-tunnel': 'infra', 'integration-feed': 'data', 'integration-reels': 'data', 'integration-timeout': 'design', 'linux-env': 'infra',
};

// id는 면접 준비 화면과 같아서 거기서 고친 답변과 학습 완료 기록을 그대로 읽는다
const basics = practiceCards(topicCards('tech', BACKEND_TOPICS, topic => topic.category));
const experience = TECH_STUDY.flatMap(group => techStudyCards(group).map(card => ({ ...card, category: ITEM_PLACE[card.id] || PLACE[group.id], source: '마이쿠키 경험' })));
export const STUDY_CARDS = [...basics, ...experience];
