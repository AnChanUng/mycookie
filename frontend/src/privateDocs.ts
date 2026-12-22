import api from './api';

// 서버에만 두는 소유자 자료(면접 준비, 비공개 문제집). 화면 코드에 두면 배포 파일로 누구나 받을 수 있어,
// 서버가 권한을 확인한 뒤에만 내려 준다(OwnerDocumentController, PrivateBankDataController).
// 여기에는 문서 이름과 읽고 쓰는 방법만 둔다. 자료 내용은 두지 않는다
export const PRIVATE_DOCS = [
  { key: 'experiences', label: '경험 정리' },
  { key: 'interview-answers', label: '공식 면접 질문과 답변' },
  { key: 'interview-snapshots', label: '답변 보관본' },
  { key: 'answer-cores', label: '답변 핵심어' },
  { key: 'portfolio-followups', label: '포트폴리오 꼬리질문' },
  { key: 'portfolio-topics', label: '포트폴리오 기술 질문' },
  { key: 'prep-focus', label: '직무 집중 준비' },
  { key: 'prep-company', label: '기업 집중 준비' },
  { key: 'prep-plan', label: '기업 면접 준비' },
  { key: 'prep-plan-depth', label: '기업 면접 준비 단계별 질문' },
  { key: 'others-interviews', label: '면접 복기 자료' },
  { key: 'company-interviews', label: '기업별 면접 질문' },
  // 화면에서 직접 고쳐 서버에만 있는 문서. 전체 내려받기와 복원에서 빠지지 않게 여기에도 둔다
  { key: 'resume-deck', label: '이력서 꼬리질문' },
  { key: 'study-glossary', label: '기술 용어집' },
  { key: 'company-prep-state', label: '기업 면접 준비 상태' },
  { key: 'tech-interview', label: '예전 이력서 면접 자료' },
  { key: 'webnote-interview', label: '웹노트 질문지' },
  { key: 'official-interview-edits', label: '공식 질문 편집 내용' },
  { key: 'answer-templates', label: '답변 템플릿 고친 내용' },
  { key: 'interview-method', label: '면접준비 방법' },
];
// 비공개 문제집은 읽는 권한이 달라(문제집이 열린 계정도 읽는다) 따로 저장한다
export const PRIVATE_BANKS = { key: 'private-banks', label: '비공개 문제집' };

// 서버가 받는 크기(글자 수). 넘으면 올리기 전에 알려 준다
export const DOC_MAX_CHARS = 300_000;
export const BANKS_MAX_CHARS = 4_000_000;

const options = (token: string) => ({ headers: { Authorization: `Bearer ${token}` }, timeout: 30000 });
const docUrl = (key: string) => (key === PRIVATE_BANKS.key ? '/private/bank-data' : `/private/docs/${key}`);

/** 서버에 저장된 자료와 저장 시각. 아직 없으면 data가 null */
export async function readPrivate(key: string, token: string) {
  const { data } = await api.get(docUrl(key), options(token));
  return { data: data?.data ?? null, updatedAt: data?.updatedAt || null };
}

/** 자료를 통째로 덮어쓴다(소유자만) */
export async function writePrivate(key: string, value: unknown, token: string) {
  const { data } = await api.put(docUrl(key), { data: value }, options(token));
  return { updatedAt: data?.updatedAt || null };
}

// 올리기 전에 모양과 크기를 본다. 문제가 있으면 이유를 돌려준다
export function privateProblem(key: string, value: unknown): string {
  const banks = key === PRIVATE_BANKS.key;
  if (banks ? !Array.isArray(value) || !value.length || value.some(g => typeof g?.key !== 'string' || !Array.isArray(g?.banks))
    : !value || typeof value !== 'object' || (!Array.isArray(value) && !Object.keys(value).length)) return '자료 모양이 맞지 않아요.';
  const size = JSON.stringify(value).length;
  const max = banks ? BANKS_MAX_CHARS : DOC_MAX_CHARS;
  return size > max ? `자료가 너무 커요(${size.toLocaleString()}자, 최대 ${max.toLocaleString()}자).` : '';
}
