import { lazy, Suspense } from 'react';
import { DEPTHS, depthName } from '../data/interviewHub';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { decodePrivateId, privatePath } from '../privatePath';
import { CompanyExam } from './exam/CompanyExam';
import RoleGate from '../components/RoleGate';
import { GlossaryProvider } from '../components/StudyGlossary';
import usePrivateDoc from '../hooks/usePrivateDoc';
import { PrivateDocStatus } from '../components/PrivateDocs';
import { PRIVATE_BANKS } from '../privateDocs';
import { findPrivateBank, privateBankId } from '../privateBankList';
import './CsNotesPage.css';
import './PrivateChanungPage.css';
import './CareerPrepPage.css';

// AWS · 현대오토에버 면접 복기 자료(다른 사람이 본 면접). 공개 메뉴에서 빼고 여기서만 연다
const OthersInterviews = lazy(() => import('./TechnicalInterviewPage'));
// 이력서 면접: 이력서·포트폴리오에서 뽑은 주제별 1~4단계 꼬리질문과 모범답안. 질문은 서버(OWNER 권한)에만 저장한다
// 예전 포트폴리오 면접은 이 화면으로 합쳤다(옛 주소로 들어오면 이 화면을 연다)
const TechInterview = lazy(() => import('./TechInterviewPage'));
const interviewDepthNames = Object.fromEntries(Object.keys(DEPTHS).map(depth => [depth, depthName(depth)]));
// 면접 준비: 흩어진 질문을 기술 카테고리 위주로 한 화면에 모은다
const InterviewHub = lazy(() => import('./InterviewHubPage'));
const WooriFisPrepPage = lazy(() => import('./WooriFisPrepPage'));
const CompanyInterviews = lazy(() => import('./CompanyInterviewsPage'));
// 자료 관리: 면접 준비 자료와 비공개 문제집을 서버에 올리고 내려받는다
const PrivateData = lazy(() => import('./PrivateDataPage'));
const StudyGlossary = lazy(() => import('./StudyGlossaryPage'));
const TechStudy = lazy(() => import('./TechStudyPage'));

// 찬웅 전용 페이지(/private/chanung). 서버가 OWNER 권한을 확인한 계정으로 로그인해야 열린다.
// 문제 데이터는 화면 코드에 두지 않고, 서버가 권한을 확인한 뒤에만 내려 준다(/private/bank-data)
// 화면 안 링크는 알아보기 어려운 주소로 만든다(privatePath.js)
const BASE = privatePath();


export default function PrivateChanungPage() {
  // 화면 안 주소는 privatePath.js에 정의된 형식을 사용한다
  const { code } = useParams();
  const id = code ? decodePrivateId(code) : undefined;

  return <RoleGate role="OWNER" title="찬웅 전용 페이지"><GlossaryProvider><PrivateChanung id={id} /></GlossaryProvider></RoleGate>;
}

function PrivateChanung({ id }: { id? }) {
  const { search, hash } = useLocation();
  const trouble = id === 'trouble';
  const admin = id === 'admin';
  const banks = id === 'banks';
  const interviews = id === 'interviews';
  const techInterview = id === 'tech-interview';
  const portfolioInterview = id === 'portfolio-interview';
  const webnoteInterview = id === 'webnote-interview';
  // 포트폴리오: 기술 항목마다 1~4단계 꼬리질문. 질문은 서버(OWNER 권한)에만 저장한다
  const portfolioTech = id === 'portfolio-tech';
  const prep = id === 'prep';
  const woorifis = id === 'woorifis';
  // 예전 COS Pro 연습 주소는 우리FIS 면접 준비로 보낸다
  const cosPro = id === 'woorifis-cos-pro';
  // 이력서 꼬리질문(이력서와 포트폴리오 기준, 1~4단계). 질문은 서버(OWNER 권한)에만 저장한다
  const resumeDeck = id === 'resume-deck';
  const dataAdmin = id === 'data';
  // 기업별 면접 질문(내가 본 곳, 지인이 본 곳). 질문은 서버(OWNER 권한)에만 저장한다
  const companies = id === 'company-interviews';

  // 트러블슈팅 기록은 관리자 페이지로 옮겼다
  if (trouble) return <Navigate to="/admin?tab=trouble" replace />;
  if (prep) return <Navigate to={{ pathname: BASE, search, hash }} replace />;
  if (woorifis) return <Suspense fallback={<p role="status">우리FIS 면접 준비를 불러오는 중…</p>}><WooriFisPrepPage /></Suspense>;
  if (cosPro) return <Navigate to={privatePath('woorifis')} replace />;
  if (companies) return <Suspense fallback={<p role="status">기업별 면접 질문을 불러오는 중…</p>}><CompanyInterviews /></Suspense>;
  if (id === 'study-glossary') return <Suspense fallback={<p role="status">기술 용어집을 불러오는 중…</p>}><StudyGlossary /></Suspense>;
  if (id === 'tech-study') return <Suspense fallback={<p role="status">기술 공부를 불러오는 중…</p>}><TechStudy /></Suspense>;
  if (dataAdmin) return <Suspense fallback={<p role="status">자료 관리를 불러오는 중…</p>}><PrivateData back={{ to: BASE, label: '← 면접 준비' }} /></Suspense>;
  if (!id) return <Suspense fallback={<p role="status">면접 준비를 불러오는 중…</p>}><InterviewHub back={{ to: '/', label: '← 홈으로' }}
    extras={<p><Link to={privatePath('data')}>자료 관리</Link></p>} /></Suspense>;
  // 예전 학습 주소도 통합 페이지의 이력서 탭으로 연다. 편집 화면만 명시적으로 유지한다.
  const editResume = new URLSearchParams(search).get('edit') === '1';
  if ((techInterview || resumeDeck) && !editResume) return <Navigate to={{ pathname: BASE, search: '?c=resume', hash }} replace />;
  if (techInterview) return <Suspense fallback={<p role="status">이력서 면접을 불러오는 중…</p>}><TechInterview back={{ to: BASE, label: '← 찬웅 전용 페이지' }} title="이력서 면접" resumeOnly recording={false}
    depthNames={interviewDepthNames} maxDepth={3}
    intro="이력서에 적은 경험을 Depth 1 개념, Depth 2 선택 이유, Depth 3 한계와 검증 순서로 연습해요." /></Suspense>;
  if (resumeDeck) return <Suspense fallback={<p role="status">이력서 꼬리질문을 불러오는 중…</p>}><TechInterview back={{ to: BASE + '?c=resume', label: '← 이력서 꼬리질문' }} doc="resume-deck" title="이력서 꼬리질문" recording={false}
    depthNames={interviewDepthNames} maxDepth={3}
    intro="이력서와 포트폴리오 경험에서 개념, 선택 이유, 한계와 검증을 Depth 1~3으로 연습해요." /></Suspense>;
  if (portfolioInterview) return <Navigate to={privatePath('tech-interview')} replace />;
  if (webnoteInterview) return <Suspense fallback={<p role="status">웹노트 질문지를 불러오는 중…</p>}><TechInterview back={{ to: BASE, label: '← 찬웅 전용 페이지' }} doc="webnote-interview" title="웹노트 질문지"
    depthNames={{ 1: 'Lv.1 · 기초', 2: 'Lv.2 · 실무', 3: 'Lv.3 · 심화' }}
    intro="웹노트 문답과 백엔드 실무 주제를 Lv.1 기초, Lv.2 실무, Lv.3 심화로 나눠 연습해요. 왜 썼고, 어떤 상황에서 겪었고, 어떻게 해결했는지로 답해 보세요." /></Suspense>;
  if (portfolioTech) return <Navigate to="/chanung/deloitte?section=portfolio" replace />;
  if (interviews) return <Suspense fallback={<p role="status">면접 자료를 불러오는 중…</p>}><OthersInterviews back={{ to: privatePath('company-interviews'), label: '← 기업별 면접 (지인 후기)' }} /></Suspense>;
  // 관리자 모니터링은 /admin(관리자 계정)으로 옮겼다
  if (admin) return <Navigate to="/admin" replace />;
  // 남은 주소는 비공개 문제집이다. 이때만 서버에서 문제집을 받는다
  return <PrivateBankRoutes id={id} list={banks} />;
}

// 비공개 문제집 목록 또는 문제집 하나(list가 참이면 목록)
function PrivateBankRoutes({ id, list }: { id?; list? }) {
  const banks = usePrivateDoc(PRIVATE_BANKS.key);
  if (banks.status !== 'ready') return <div className="fade-in"><PrivateDocStatus state={{ ...banks, missing: [PRIVATE_BANKS.key] }} what="문제집을" /></div>;
  const groups = Array.isArray(banks.data) ? banks.data : [];
  if (list) return <PrivateBanks groups={groups} />;
  const found = findPrivateBank(groups, id);
  if (!found) return <div className="fade-in"><p role="alert">찾을 수 없는 문제집입니다. <Link to={privatePath('banks')}>비공개 문제집 목록</Link></p></div>;
  return <CompanyExam company={found.bank} back={{ to: privatePath('banks'), label: '← 비공개 문제집' }} />;
}

// 비공개 문제집 목록(첫 화면의 카드 한 칸에서 들어온다)
function PrivateBanks({ groups }: { groups? }) {
  return (
    <div className="fade-in">
      <div className="page-header">
        <Link to={BASE} className="back-link">← 찬웅 전용 페이지</Link>
        <h1>비공개 문제집</h1>
      </div>
      {groups.map(group => (
        <section key={group.key} style={{ marginTop: 24 }}>
          <div className="section-title">{group.name}</div>
          {group.desc && <p className="exam-lede">{group.desc}</p>}
          <div className="exam-company-grid">
            {group.banks.map(bank => (
              <Link key={privateBankId(group, bank)} to={privatePath(privateBankId(group, bank))} className="exam-company-card">
                <span className="exam-company-abbr">{bank.abbr}</span>
                <span className="exam-company-name">{bank.name}</span>
                {bank.source?.label && <span className="exam-company-source">{bank.source.label}</span>}
                <span className="exam-company-meta">{bank.meta}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
