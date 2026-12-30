import { STUDY_PATH } from './algorithmStudy';
import RoleGate from './components/RoleGate';
import { Suspense, lazy, useEffect, useState } from 'react';
import api from './api';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import PracticeEntry from './components/PracticeEntry';
import ScrollToTop from './components/ScrollToTop';
import Layout from './components/Layout';
import Home from './pages/Home';
import Main from './pages/Main';
const CookieTreePage = lazy(() => import('./pages/CookieTreePage'));
const Landing = lazy(() => import('./pages/Landing'));
import { RenewalNotice, RenewalShell } from './Renewal';
import { MAINTENANCE } from './maintenance';
import './App.css';
import './exam.css';
// 안쪽 화면을 첫 화면과 같은 스타일로 덮어쓴다. 반드시 다른 CSS보다 뒤에 둔다
import './styles/inner.css';
// 2.0: 안쪽 화면을 새 첫 화면(둥근 큰 카드, 연한 색)에 맞춘다. inner.css 뒤에 둔다
import './styles/v2.css';
// 2.0 공통 패널(머리말 펼침 메뉴, 채팅 창)
import './styles/v2-shared.css';
import './styles/v2-pages.css';

const PromotionExamPage = lazy(() => import('./pages/PromotionExamPage'));
const ChangelogPage = lazy(() => import('./pages/ChangelogPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const BugHuntPage = lazy(() => import('./pages/BugHuntPage'));
const ExperiencePage = lazy(() => import('./pages/ExperiencePage'));
const CompanyPrepPage = lazy(() => import('./pages/CompanyPrepPage'));
const DeloitteAiFocusPage = lazy(() => import('./pages/DeloitteAiFocusPage'));
const DeloitteLoyaltyPage = lazy(() => import('./pages/DeloitteLoyaltyPage'));
const WooriFisPrepPage = lazy(() => import('./pages/WooriFisPrepPage'));
const ChanungPage = lazy(() => import('./pages/ChanungPage'));
const CategoryPage = lazy(() => import('./pages/CategoryPage'));
const QuestionPage = lazy(() => import('./pages/QuestionPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const AccountRetryPage = lazy(() => import('./pages/AccountRetryPage'));
const CsHubPage = lazy(() => import('./pages/CsHubPage'));
const InterviewPracticePage = lazy(() => import('./pages/InterviewPracticePage'));
const CsNotesPage = lazy(() => import('./pages/CsNotesPage'));
const WebEssentialsPage = lazy(() => import('./pages/WebEssentialsPage'));
const BackendInterviewPage = lazy(() => import('./pages/TechStudyPage').then(m => ({ default: m.BackendInterviewPage })));
const WebPage = lazy(() => import('./pages/WebPage'));
const AiPage = lazy(() => import('./pages/AiPage'));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'));
const TierShopPage = lazy(() => import('./pages/TierShopPage'));
const PaymentResultPage = lazy(() => import('./pages/PaymentResultPage'));
const RankPage = lazy(() => import('./pages/RankPage'));
const PointShopPage = lazy(() => import('./pages/PointShopPage'));
const PointHistoryPage = lazy(() => import('./pages/PointHistoryPage'));
const QuestPage = lazy(() => import('./pages/QuestPage'));
const TechBlogsPage = lazy(() => import('./pages/TechBlogsPage'));
const ShortsPage = lazy(() => import('./pages/ShortsPage'));
const CertificationsPage = lazy(() => import('./pages/CertificationsPage'));
const ExamListPage = lazy(() => import('./pages/ExamListPage'));
const SpringWrittenPractice = lazy(() => import('./pages/SpringWrittenPractice'));
const ExamCompanyPage = lazy(() => import('./pages/ExamCompanyPage'));
const PrivateChanungPage = lazy(() => import('./pages/PrivateChanungPage'));
const PrivateBanksPage = lazy(() => import('./pages/PrivateBanksPage'));
const PrivateRedirect = lazy(() => import('./pages/PrivateRedirect'));
const AdminRoute = lazy(() => import('./pages/AdminRoute'));
const TopicPage = lazy(() => import('./pages/TopicPage'));
const AlgoPage = lazy(() => import('./pages/AlgoPage'));
const AlgorithmStudyPage = lazy(() => import('./pages/AlgorithmStudyPage'));
const DuelPage = lazy(() => import('./pages/DuelPage'));
const CalcPage = lazy(() => import('./pages/CalcPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const WeakPage = lazy(() => import('./pages/WeakPage'));
const DailyPracticePage = lazy(() => import('./pages/DailyPracticePage'));
const ConceptPage = lazy(() => import('./pages/ConceptPage'));
const AuthCallbackPage =lazy(() => import('./pages/AuthCallbackPage'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const DevLogPage = lazy(() => import('./pages/DevLogPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const VerifyEmailPage = lazy(() => import('./pages/AuthEmailPage').then(m => ({ default: m.VerifyEmailPage })));
const ResetPasswordPage = lazy(() => import('./pages/AuthEmailPage').then(m => ({ default: m.ResetPasswordPage })));
const NewsletterConfirmPage = lazy(() => import('./pages/AuthEmailPage').then(m => ({ default: m.NewsletterConfirmPage })));
const NewsletterUnsubscribePage = lazy(() => import('./pages/AuthEmailPage').then(m => ({ default: m.NewsletterUnsubscribePage })));

function WebEssentialsRedirect() {
  const { hash, search } = useLocation();
  return <Navigate to={`/web-essentials${search}${hash}`} replace />;
}

// 예전 기업 소식(/news)은 기술블로그 화면의 뉴스룸으로 합쳤다. 회사 고르기 같은 주소 값은 그대로 넘긴다.
// 예전 주소의 회사가 기술블로그에만 있으면(예: 토스) 뉴스룸 대신 기술블로그로 보내 회사 조건을 지킨다
function NewsRedirect() {
  const { search } = useLocation();
  const company = new URLSearchParams(search).get('company') || '';
  const [kind, setKind] = useState(company ? null : 'newsroom');
  useEffect(() => {
    if (!company) return;
    let alive = true;
    api.get('/news', { params: { kind: 'newsroom', page: 0, size: 1 }, timeout: 15000 })
      .then(({ data }) => { if (alive) setKind((data.companies || []).includes(company) ? 'newsroom' : 'tech'); })
      .catch(() => { if (alive) setKind('newsroom'); });
    return () => { alive = false; };
  }, [company]);
  if (!kind) return null;
  const next = new URLSearchParams(search);
  if (kind === 'tech') next.delete('kind'); else next.set('kind', kind);
  return <Navigate to={`/tech-blogs?${next}`} replace />;
}

function AlgorithmStudyRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={STUDY_PATH + search + hash} replace />;
}

function App() {
  if (MAINTENANCE) return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="x/c7e19b4f2d" element={<RenewalShell />}>
          <Route index element={<PrivateChanungPage />} />
          <Route path=":code" element={<PrivateChanungPage />} />
        </Route>
        <Route path="private/chanung" element={<PrivateRedirect />} />
        <Route path="private/chanung/:id" element={<PrivateRedirect />} />
        <Route path="admin/cu" element={<Navigate to="/admin" replace />} />
        <Route path="admin" element={<RenewalShell />}><Route index element={<AdminRoute />} /></Route>
        {/* 리뉴얼 기간에도 패치노트 · 약관은 공개한다 */}
        <Route element={<RenewalShell footer />}>
          <Route path="changelog" element={<ChangelogPage />} />
          <Route path="terms" element={<LegalPage kind="terms" />} />
          <Route path="privacy" element={<LegalPage kind="privacy" />} />
        </Route>
        <Route path="*" element={<RenewalNotice />} />
      </Routes>
    </BrowserRouter>
  );
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        {/* 기존 공유 주소에서도 라이노 스터디를 열 수 있게 한다. */}
        <Route path="x/a83d5e07c1" element={<AlgorithmStudyRedirect />} />
        <Route path="rhino" element={<AlgorithmStudyRedirect />} />
        <Route path={STUDY_PATH.slice(1)} element={<Suspense fallback={null}><AlgorithmStudyPage /></Suspense>} />
        <Route path="cookie-tree" element={<Suspense fallback={null}><CookieTreePage /></Suspense>} />
        <Route path="/" element={<Layout />}>
          <Route index element={<Main />} />
          {/* AI 학습 코치는 내렸다. 예전 주소는 첫 화면으로 보낸다 */}
          <Route path="study-coach" element={<Navigate to="/" replace />} />
          <Route path="intro" element={<Landing />} />
          <Route path="all" element={<Home />} />
          <Route path="category/:slug" element={<CategoryPage />} />
          <Route path="question/:id" element={<QuestionPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="account/retry" element={<AccountRetryPage />} />
          <Route path="daily/:day" element={<DailyPracticePage />} />
          <Route path="concepts/:slug" element={<ConceptPage />} />
          <Route path="auth/callback"element={<AuthCallbackPage />} />
          <Route path="auth/verify-email" element={<VerifyEmailPage />} />
          <Route path="auth/reset-password" element={<ResetPasswordPage />} />
          <Route path="newsletter/confirm" element={<NewsletterConfirmPage />} />
          <Route path="newsletter/unsubscribe" element={<NewsletterUnsubscribePage />} />
          {/* 내 학습은 내 계정 안으로 옮겼다. 예전 주소는 그 메뉴로 보낸다 */}
          <Route path="stats" element={<Navigate to="/account#records" replace />} />
          <Route path="cs" element={<CsHubPage />} />
          <Route path="cs/:company" element={<ExamCompanyPage />} />
          <Route path="interview" element={<InterviewPracticePage />} />
          {/* AWS · 현대오토에버 면접 자료는 관리자 페이지(다른 사람 면접)로 옮김 */}
          <Route path="technical-interview" element={<Navigate to="/cs" replace />} />
          <Route path="p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/technical" element={<Navigate to="/private/chanung/interviews" replace />} />
          <Route element={<RoleGate role="OWNER" title="면접준비하기"><Outlet /></RoleGate>}>
          <Route path="chanung" element={<PracticeEntry suffix="/companies" />} />
          <Route path="p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/companies" element={<CompanyPrepPage />} />
          <Route path="p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/ai-focus" element={<DeloitteAiFocusPage />} />
          <Route path="p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/loyalty" element={<DeloitteLoyaltyPage />} />
          <Route path="p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/woorifis" element={<WooriFisPrepPage />} />
          <Route path="chanung/woorifis" element={<PracticeEntry suffix="/woorifis" />} />
          <Route path="chanung/deloitte/loyalty" element={<PracticeEntry suffix="/loyalty" />} />
          <Route path="chanung/deloitte" element={<PracticeEntry />} />
          <Route path="chanung/deloitte/ai" element={<PracticeEntry suffix="/ai-focus" />} />
          <Route path="p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9" element={<ChanungPage />} />
          <Route path="chanung/experience" element={<PracticeEntry suffix="/experience" />} />
          <Route path="p/7b92e1c4-a6d8-4f03-9c51-26de8a740bf9/experience" element={<ExperiencePage />} />
          <Route path="chanung/company" element={<PracticeEntry />} />
          </Route>
          <Route path="ai-interview" element={<Navigate to="/" replace />} />
          <Route path="notes/:id?" element={<CsNotesPage />} />
          {/* 예전 기업 소식은 기술블로그 화면의 뉴스룸으로 합쳤다. 회사 고르기(?company=)는 그대로 넘긴다 */}
          <Route path="news" element={<NewsRedirect />} />
          <Route path="backend-interview" element={<BackendInterviewPage />} />
          <Route path="web-essentials/:id?" element={<WebEssentialsPage />} />
          <Route path="notes/web-essentials" element={<WebEssentialsRedirect />} />
          <Route path="web" element={<WebPage />} />
          <Route path="tech-blogs" element={<TechBlogsPage />} />
          <Route path="shorts" element={<ShortsPage />} />
          <Route path="certifications" element={<CertificationsPage />} />
          <Route path="web/practical/architecture/:id?" element={<Navigate to="/web" replace />} />
          <Route path="web/practical/spring-written" element={<SpringWrittenPractice />} />
          <Route path="web/:company" element={<ExamCompanyPage />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="tiers" element={<TierShopPage />} />
          <Route path="rank" element={<RankPage />} />
          <Route path="shop" element={<PointShopPage />} />
          <Route path="points" element={<PointHistoryPage />} />
          <Route path="quests" element={<QuestPage />} />
          <Route path="payments/success" element={<PaymentResultPage ok />} />
          <Route path="payments/fail" element={<PaymentResultPage ok={false} />} />
          <Route path="ai" element={<AiPage />} />
          <Route path="ai/:company" element={<ExamCompanyPage />} />
          <Route path="major" element={<Navigate to="/exam" replace />} />
          <Route path="major/:company" element={<ExamCompanyPage />} />
          <Route path="major-exam" element={<Navigate to="/notes" replace />} />
          <Route path="exam" element={<ExamListPage />} />
          <Route path="exam/category/:category" element={<ExamListPage />} />
          <Route path="exam/:company" element={<ExamCompanyPage />} />
          {/* 예전 SSAFY 메뉴. DB 문제집은 웹 개발 아래(/web/db)로 옮겼다 */}
          <Route path="ssafy" element={<Navigate to="/web" replace />} />
          <Route path="ssafy/*" element={<Navigate to="/web/db" replace />} />
          {/* NCS와 인적성 화면은 내렸다. 옛 주소는 홈으로 넘긴다 */}
          <Route path="aptitude" element={<Navigate to="/" replace />} />
          <Route path="aptitude/:company" element={<Navigate to="/" replace />} />
          <Route path="computer-general" element={<Navigate to="/private/chanung" replace />} />
          {/* 관리자: 들어오는 주소는 /private/chanung, 화면 안에서는 메뉴 이름이 안 보이는 주소(privatePath.js) */}
          {/* 신규 개발자 안내: 들어오는 주소는 /private/bomin(개발 일지가 먼저), 화면에서는 알아보기 어려운 주소 */}
          <Route path="private/bomin" element={<Navigate to="/x/f9aa1502c8/log" replace />} />
          <Route path="x/f9aa1502c8" element={<OnboardingPage />} />
          <Route path="private/bomin/log" element={<Navigate to="/x/f9aa1502c8/log" replace />} />
          <Route path="x/f9aa1502c8/log" element={<DevLogPage />} />
          <Route path="private/banks" element={<PrivateBanksPage />} />
          <Route path="private/banks/:id" element={<PrivateBanksPage />} />
          <Route path="x/c7e19b4f2d" element={<PrivateChanungPage />} />
          <Route path="x/c7e19b4f2d/:code" element={<PrivateChanungPage />} />
          <Route path="private/chanung" element={<PrivateRedirect />} />
          <Route path="private/chanung/:id" element={<PrivateRedirect />} />
          <Route path="topics" element={<TopicPage />} />
          <Route path="algo" element={<AlgoPage />} />
          <Route path="calc" element={<CalcPage />} />
          <Route path="promotion-exam" element={<PromotionExamPage />} />
          <Route path="bug-hunt" element={<BugHuntPage />} />
          <Route path="duel" element={<DuelPage />} />
          <Route path="duel/:code" element={<DuelPage />} />
          <Route path="ncs" element={<Navigate to="/" replace />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="weak" element={<WeakPage />} />
          <Route path="admin/cu" element={<Navigate to="/admin" replace />} />
          {/* 관리자 모니터링: ADMIN 권한 계정으로 로그인해야 열린다 */}
          <Route path="admin" element={<AdminRoute />} />
          <Route path="changelog" element={<ChangelogPage />} />
          <Route path="terms" element={<LegalPage kind="terms" />} />
          <Route path="privacy" element={<LegalPage kind="privacy" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
