import { Navigate, useParams } from 'react-router-dom';
import { COMPANIES, EXAM_CATEGORIES, companyPath, companyTitle, companyDescription } from '../data/examQuestions';
import { usePageMeta } from '../seo';
import { CompanyExam } from './exam/CompanyExam';

// 따로 상단 메뉴를 가진 분류(hub)에서 풀이 화면을 열었을 때 돌아갈 메뉴 이름
const HUB_NAMES: Record<string, string> = { ssafy: 'SSAFY', aptitude: 'NCS/인적성', major: '필기이론', web: '웹', ai: 'AI', cs: 'CS와 면접' };

// 검색 결과와 공유 미리보기에 쓸 한두 문장 설명(약 120자)
export default function ExamCompanyPage() {
  const { company: key } = useParams();
  const company = COMPANIES.find(c => c.slug === key || c.key === key);
  // 같은 문제집이 여러 주소(/exam, /web, /cs 등)로 열려도 정규 주소는 메뉴가 쓰는 주소(companyPath) 하나로 모은다
  usePageMeta(company?.ready ? { title: companyTitle(company), description: companyDescription(company), path: companyPath(company) } : {});
  if (!company || !company.ready) return <Navigate to="/exam" replace />;
  const category = EXAM_CATEGORIES.find(c => c.key === company.category);
  const back = category?.hub ? { to: `/${category.hub}`, label: `← ${HUB_NAMES[category.hub] || category.name}` }
    : category ? { to: `/exam/category/${category.key}`, label: `← ${category.name}` } : undefined;
  return <CompanyExam company={company} back={back} />;
}
