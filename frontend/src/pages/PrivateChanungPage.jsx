import { lazy, Suspense, useEffect, useState } from 'react';
import api from '../api';
import { DEPTHS } from '../data/interviewHub';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { decodePrivateId, privatePath } from '../privatePath';
import { CompanyExam } from './ExamCompanyPage';
import RoleGate from '../components/RoleGate';
import './CsNotesPage.css';
import './PrivateChanungPage.css';
import './CareerPrepPage.css';

// AWS · 현대오토에버 면접 복기 자료(다른 사람이 본 면접). 공개 메뉴에서 빼고 여기서만 연다
const OthersInterviews = lazy(() => import('./TechnicalInterviewPage'));
// 이력서 면접: 이력서·포트폴리오에서 뽑은 주제별 1~4단계 꼬리질문과 모범답안. 질문은 서버(OWNER 권한)에만 저장한다
// 예전 포트폴리오 면접은 이 화면으로 합쳤다(옛 주소로 들어오면 이 화면을 연다)
const TechInterview = lazy(() => import('./TechInterviewPage'));
// 면접 준비: 흩어진 질문을 기술 카테고리 위주로 한 화면에 모은다
const InterviewHub = lazy(() => import('./InterviewHubPage'));
const CosProPracticePage = lazy(() => import('./CosProPracticePage'));

// 찬웅 전용 페이지(/private/chanung). 서버가 OWNER 권한을 확인한 계정으로 로그인해야 열린다.
// 문제 데이터는 권한을 확인한 뒤에만 따로 불러와 공개 화면 번들과 분리한다
// 화면 안 링크는 알아보기 어려운 주소로 만든다(privatePath.js)
const BASE = privatePath();

const CAREER_SECTIONS = [
  { id: 'woorifis', label: '우리FIS', pages: ['woorifis-cos-pro'] },
  { id: 'prep', label: '면접 준비', pages: ['tech-interview', 'resume-deck', 'webnote-interview', 'interviews'] },
  { id: 'banks', label: '비공개 문제집', pages: [] },
];

// 이력서에 링크로 건 블로그 글. 이력서가 바뀌면 여기도 같이 맞춘다
const RESUME_BLOG_LINKS = [
  ['개발 워크플로 자동화와 장애 알림', 'https://cookie.tistory.com/247'],
  ['홈서버 구축과 DB 이전', 'https://cookie.tistory.com/258'],
];

export default function PrivateChanungPage() {
  // 화면 안 주소는 privatePath.js에 정의된 형식을 사용한다
  const { code } = useParams();
  const id = code ? decodePrivateId(code) : undefined;

  return (
    <RoleGate role="OWNER" title="나의 취업 준비">
      <CareerPrepHeader id={id} />
      <PrivateChanung id={id} />
    </RoleGate>
  );
}

function CareerPrepHeader({ id }) {
  return (
    <header className="career-prep-header">
      <Link to={BASE} className="career-prep-brand" aria-current={id ? undefined : 'page'}>
        <img src="/brand-cookie.svg" alt="" width="24" height="24" />
        나의 취업 준비
      </Link>
      <nav aria-label="나의 취업 준비 바로가기">
        {CAREER_SECTIONS.map(section => {
          const current = id === section.id ? 'page' : section.pages.includes(id) ? 'location' : undefined;
          return <Link key={section.id} to={privatePath(section.id)} aria-current={current}>{section.label}</Link>;
        })}
      </nav>
    </header>
  );
}

function PrivateChanung({ id }) {
  const { search } = useLocation();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);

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
  const cosPro = id === 'woorifis-cos-pro';
  // 이력서 꼬리질문(이력서와 포트폴리오 기준, 1~4단계). 질문은 서버(OWNER 권한)에만 저장한다
  const resumeDeck = id === 'resume-deck';

  useEffect(() => {
    if (data || !id || trouble || admin || interviews || techInterview || portfolioInterview || webnoteInterview || portfolioTech || prep || woorifis || cosPro || resumeDeck) return;
    let alive = true;
    import('../data/privateBanks')
      .then(m => { if (alive) setData(m); })
      .catch(() => { if (alive) setLoadError(true); });
    return () => { alive = false; };
  }, [data, id, trouble, admin, interviews, techInterview, portfolioInterview, webnoteInterview, portfolioTech, prep, woorifis, cosPro, resumeDeck]);

  // 트러블슈팅 기록은 관리자 페이지로 옮겼다
  if (trouble) return <Navigate to="/admin?tab=trouble" replace />;
  if (prep) return <Suspense fallback={<p role="status">면접 준비를 불러오는 중…</p>}><InterviewHub back={{ to: BASE, label: '← 나의 취업 준비' }} extras={<PrivateExtras />} /></Suspense>;
  if (woorifis) return <WooriFisPrep />;
  if (cosPro) return <Suspense fallback={<p role="status">문제를 불러오는 중…</p>}><CosProPracticePage /></Suspense>;
  if (!id) {
    // 기존 면접 분류 링크는 같은 분류를 새 면접 준비 경로에서 연다
    if (new URLSearchParams(search).has('c')) return <Navigate to={{ pathname: privatePath('prep'), search }} replace />;
    return <CareerPrepHome />;
  }
  if (techInterview) return <Suspense fallback={<p role="status">이력서 면접을 불러오는 중…</p>}><TechInterview back={{ to: BASE, label: '← 찬웅 전용 페이지' }} title="이력서 면접" resumeOnly recording={false}
    intro="이력서에 기재한 경력과 프로젝트를 바탕으로 기본 질문부터 4단계 꼬리질문까지 연습해요." /></Suspense>;
  if (resumeDeck) return <Suspense fallback={<p role="status">이력서 꼬리질문을 불러오는 중…</p>}><TechInterview back={{ to: privatePath('prep'), label: '← 면접 준비' }} doc="resume-deck" title="이력서 꼬리질문" recording={false}
    depthNames={Object.fromEntries(Object.entries(DEPTHS).map(([d, name]) => [d, `${d}단계 ${name}`]))}
    intro="이력서와 포트폴리오에 적은 경험마다 동작 원리, 선택 이유, 한계와 검증, 대규모 상황 순으로 깊어지는 꼬리질문이에요. 자료는 아래 질문 등록에 붙여 넣어 서버에 저장해요." /></Suspense>;
  if (portfolioInterview) return <Navigate to={privatePath('tech-interview')} replace />;
  if (webnoteInterview) return <Suspense fallback={<p role="status">웹노트 질문지를 불러오는 중…</p>}><TechInterview back={{ to: BASE, label: '← 찬웅 전용 페이지' }} doc="webnote-interview" title="웹노트 질문지"
    depthNames={{ 1: 'Lv.1 · 기초', 2: 'Lv.2 · 실무', 3: 'Lv.3 · 심화' }}
    intro="웹노트 문답과 백엔드 실무 주제를 Lv.1 기초, Lv.2 실무, Lv.3 심화로 나눠 연습해요. 왜 썼고, 어떤 상황에서 겪었고, 어떻게 해결했는지로 답해 보세요." /></Suspense>;
  if (portfolioTech) return <Navigate to="/chanung/deloitte?section=portfolio" replace />;
  if (interviews) return <Suspense fallback={<p role="status">면접 자료를 불러오는 중…</p>}><OthersInterviews back={{ to: BASE, label: '← 찬웅 전용 페이지' }} /></Suspense>;
  // 관리자 모니터링은 /admin(관리자 계정)으로 옮겼다
  if (admin) return <Navigate to="/admin" replace />;
  if (loadError) return <div className="fade-in"><p role="alert">문제집을 불러오지 못했습니다. 새로고침해 주세요.</p></div>;
  if (!data) return <div className="fade-in"><p role="status">문제집을 불러오는 중…</p></div>;

  if (banks) return <PrivateBanks data={data} />;
  if (id) {
    const found = data.findPrivateBank(id);
    if (!found) return <div className="fade-in"><p role="alert">찾을 수 없는 문제집입니다. <Link to={privatePath('banks')}>비공개 문제집 목록</Link></p></div>;
    return <CompanyExam company={found.bank} back={{ to: privatePath('banks'), label: '← 비공개 문제집' }} />;
  }
  return <Navigate to={BASE} replace />;
}

function CareerPrepHome() {
  return (
    <div className="career-prep fade-in">
      <Link to="/" className="back-link">← 나의쿠키 홈</Link>
      <h1>나의 취업 준비</h1>
      <nav className="career-prep-links" aria-label="나의 취업 준비 메뉴">
        <PrepLink id="woorifis" title="우리FIS" description="코딩테스트 · COS Pro 1급" />
        <PrepLink id="prep" title="면접 준비" description="기술 질문 · 이력서 꼬리질문 · 인성" />
      </nav>
    </div>
  );
}

function WooriFisPrep() {
  return (
    <div className="career-prep fade-in">
      <Link to={BASE} className="back-link">← 나의 취업 준비</Link>
      <h1>우리FIS</h1>
      <nav className="career-prep-links" aria-label="우리FIS 준비 메뉴">
        <PrepLink id="woorifis-cos-pro" title="COS Pro" description="1급 코딩테스트 연습" />
      </nav>
    </div>
  );
}

function PrepLink({ id, title, description }) {
  return (
    <Link to={privatePath(id)} className="career-prep-link">
      <strong>{title}</strong>
      <span aria-hidden="true">→</span>
      <small>{description}</small>
    </Link>
  );
}

// 면접 준비 첫 화면 오른쪽 위: 기술 블로그 새 글과 다른 자료 바로가기
// 블로그 글은 서버가 티스토리 RSS를 읽어 둔 목록(/api/v1/blog/posts)을 받는다
function PrivateExtras() {
  const [blog, setBlog] = useState({ status: 'loading', posts: [] });
  useEffect(() => {
    let alive = true;
    api.get('/blog/posts', { timeout: 15000 })
      .then(({ data }) => { if (alive) setBlog({ status: 'ready', posts: Array.isArray(data?.posts) ? data.posts.slice(0, 6) : [] }); })
      .catch(() => { if (alive) setBlog({ status: 'error', posts: [] }); });
    return () => { alive = false; };
  }, []);
  return (
    <aside className="private-extras" aria-label="다른 자료">
      <div className="private-extras-head">
        <strong>기술 블로그</strong>
        <a href="https://cookie.tistory.com" target="_blank" rel="noopener noreferrer">전체 보기 ↗</a>
      </div>
      {blog.status === 'loading' && <p className="private-extras-note" role="status">새 글을 불러오는 중…</p>}
      {blog.status !== 'loading' && !blog.posts.length && <p className="private-extras-note">새 글을 불러오지 못했어요.</p>}
      {blog.posts.length > 0 && <ul className="private-extras-posts">
        {blog.posts.map(post => <li key={post.url}>
          <a href={post.url} target="_blank" rel="noopener noreferrer">
            <span className="private-post-title">{post.title}</span>
            <span className="private-post-meta">{[post.category, post.publishedAt?.slice(0, 10).replace(/-/g, '.')].filter(Boolean).join(', ')}</span>
          </a>
        </li>)}
      </ul>}
      <div className="private-extras-pins">
        <span>이력서에 건 글</span>
        {RESUME_BLOG_LINKS.map(([name, url]) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{name}</a>)}
      </div>
      <nav className="private-extras-links" aria-label="다른 자료 바로가기">
        <Link to={privatePath('banks')}>비공개 문제집</Link>
        <Link to={privatePath('interviews')}>다른 사람 면접</Link>
      </nav>
    </aside>
  );
}

// 비공개 문제집 목록(첫 화면의 카드 한 칸에서 들어온다)
function PrivateBanks({ data }) {
  return (
    <div className="fade-in">
      <div className="page-header">
        <Link to={BASE} className="back-link">← 찬웅 전용 페이지</Link>
        <h1>비공개 문제집</h1>
      </div>
      {data.PRIVATE_GROUPS.map(group => (
        <section key={group.key} style={{ marginTop: 24 }}>
          <div className="section-title">{group.name}</div>
          {group.desc && <p className="exam-lede">{group.desc}</p>}
          <div className="exam-company-grid">
            {group.banks.map(bank => (
              <Link key={data.privateBankId(group, bank)} to={privatePath(data.privateBankId(group, bank))} className="exam-company-card">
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
