// 기업별 전공 문제집의 보기별 해설. 양이 많아 첫 화면 묶음에 넣지 않고, 해설을 처음 펼칠 때 따로 불러온다(questionDetails.ts의 loadMoreDetails)
// 문제집 파일마다 문항 id를 키로 wrong(오답 보기별 이유), tips(더 알아 둘 점)를 둔다. 보기 번호는 화면 순서(0부터)
import { COMPANIES, allQuestions } from './examQuestions';

const files = import.meta.glob('./companyDetails/*.ts', { eager: true, import: 'default' });
const byKey = Object.fromEntries(Object.entries(files).map(([path, details]) => [path.match(/([^/]+)\.ts$/)![1], details]));

// 문제집 key, 문항 목록, 해설 묶음 (questionDetails.ts의 DETAIL_SOURCES와 같은 모양)
export const COMPANY_DETAIL_SOURCES = COMPANIES
  .filter(c => byKey[c.key])
  .map(c => [c.key, allQuestions(c), byKey[c.key]]);
