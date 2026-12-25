// AI 문제집: 여러 기업 문제집에 흩어져 있던 AI, 머신러닝 문항을 한곳에 모은다.
// 문항은 원본 파일을 그대로 쓰고(복사하지 않는다) 과목만 AI 기준으로 다시 나눈다.
// 생성형 AI와 LLM, 자연어 처리, 컴퓨터 비전, AI 신뢰성과 보안 과목은 AI 문제집용으로 직접 만든 문항(aiCoreQuestions.ts)이다.
// AI 애플리케이션 개발 과목과 여러 과목에 더한 공식 문서 기반 문항은 aiOfficialQuestions.ts에 있다.
import { AI_BASICS_QUESTIONS } from './aiBasicsQuestions';
import { KICOX_PRED_QUESTIONS } from './kicoxPredictedQuestions';
import { IBKDT_QUESTIONS } from './ibkDigitalQuestions';
import { IBK_BIGDATA_B } from './ibkBigdataBQuestions';
import { AI_CORE_QUESTIONS } from './aiCoreQuestions';
import { AI_OFFICIAL_QUESTIONS } from './aiOfficialQuestions';

const DEEP = new Set(['Adam', '역전파', '활성화 함수', 'Self-Attention', '과적합', '기울기 소실', '소프트맥스', '트랜스포머']);
const ML = new Set(['K-means', '분류 평가 지표']);

const kicox = [...AI_BASICS_QUESTIONS, ...KICOX_PRED_QUESTIONS].filter(q => q.sec === 'ai');
const as = (sec) => (q) => ({ ...q, sec, set: undefined });

export const AI_QUESTIONS = [
  ...kicox.filter(q => DEEP.has(q.topic)).map(as('dl')),
  ...kicox.filter(q => ML.has(q.topic)).map(as('ml')),
  ...IBK_BIGDATA_B.filter(q => q.sec === 'bd3').map(as('ml')),
  ...IBKDT_QUESTIONS.filter(q => q.sec === 'bda').map(as('bda')),
  ...AI_CORE_QUESTIONS,
  ...AI_OFFICIAL_QUESTIONS,
];

// 공식 문서 문항을 더하기 전의 문제 수. 그때 끝까지 푼 기록의 점수를 그대로 보여 주는 데 쓴다
export const AI_OLD_SIZE = 97;

const count = (sec) => AI_QUESTIONS.filter(q => q.sec === sec).length;

export const AI_SECTIONS = {
  dl: { name: '딥러닝 기초', short: '딥러닝', sub: '역전파, 활성화 함수, 최적화, 과적합, 트랜스포머, 어텐션, PyTorch', count: count('dl') },
  ml: { name: '머신러닝, 모델링', short: '머신러닝', sub: '회귀, 분류, 군집, 앙상블, 평가 지표, 교차 검증', count: count('ml') },
  bda: { name: '빅데이터, AI 실무', short: '실무', sub: '전처리, 모델 평가, 생성형 AI, 분산 처리', count: count('bda') },
  llm: { name: '생성형 AI, LLM', short: 'LLM', sub: '디코딩, RAG, LoRA, KV 캐시, RLHF, 프롬프트 인젝션', count: count('llm') },
  aiapp: { name: 'AI 애플리케이션 개발', short: 'AI 앱', sub: 'Spring AI, 도구 호출, RAG, 벡터 검색, MCP', count: count('aiapp') },
  nlp: { name: '자연어 처리', short: 'NLP', sub: '임베딩, BERT, 어텐션, 퍼플렉서티, BLEU, LSTM', count: count('nlp') },
  cv: { name: '컴퓨터 비전', short: '비전', sub: '합성곱 계산, IoU, NMS, 배치 정규화, ResNet, 전이 학습', count: count('cv') },
  trust: { name: 'AI 신뢰성, 보안', short: '신뢰성', sub: '공정성, 설명 가능성, 데이터 누수, 드리프트, 적대적 공격, 프라이버시, LLM 보안', count: count('trust') },
};
