import { Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { applySeo } from '../seo';
import { PRIVATE_BASE, decodePrivateId, privatePath } from '../privatePath';
import useRoles from '../useRoles';
import SiteFooter from './SiteFooter';
import { Link, Outlet, useLocation } from 'react-router-dom';
import api, { warmUpBackend } from '../api';
import { track } from '../track';
import { installUsageClicks } from '../usageInsights';
import CookieAssistant from './CookieAssistant';
import StudyCount from './StudyCount';
import HeaderSearch from './HeaderSearch';
import AutoAttend from './AutoAttend';
import MemberMenu from './MemberMenu';
import NotificationBell from './NotificationBell';
import HeaderSubscribe from './HeaderSubscribe';
import SplashReady from './SplashReady';
import { account, onAccountChange } from '../sync';
import { useProgressPull } from '../hooks/useExamProgress';
import PromotionAnnouncements from './PromotionAnnouncements';
import LineIcon from './LineIcon';
import './SiteHeader.css';
import './CareerMenu.css';


// 큰 푸터(소개, 약관 링크)는 이 화면들에서만 보인다. 문제를 풀거나 노트를 읽는 공부 화면에서는 어디서든 숨기고,
// 새 공부 화면이 생겨도 따로 고치지 않아도 되게 "보일 화면"만 적는다
const FOOTER_PATHS = [/^\/$/, /^\/(intro|changelog|terms|privacy|feedback)(\/|$)/];

// 주 메뉴. 하위 화면에 있어도 해당 메뉴가 켜져 보이게 경로 묶음으로 판단한다
const startsWithAny = (p, list) => list.some(x => p === x || p.startsWith(x + '/'));
// 가운데 메뉴는 공부 분야만 둔다(내 학습은 오른쪽 위 내 계정 메뉴에서 들어간다). 웹노트, CS노트, 면접 공통질문은 "면접"을, 인적성, 자격증, 코테는 "취업 준비"를 누르면 펼쳐지고,
// 서비스 소개, 패치노트, 건의는 푸터에 있다
const NAV = [
  { to: '/', label: '홈', match: p => p === '/' },
  { to: '/exam', label: '전공필기', match: p => startsWithAny(p, ['/exam', '/duel', '/topics', '/calc', '/major', '/major-exam', '/ssafy', '/promotion-exam', '/cs']) },
  { to: '/web', label: '웹 개발', match: p => startsWithAny(p, ['/web']) },
  { to: '/ai', label: 'AI', match: p => startsWithAny(p, ['/ai']) },
  { to: '/interview', label: '면접', menu: 'interview', match: p => startsWithAny(p, ['/interview', '/backend-interview', '/web-essentials', '/notes']) },
  { to: '/tech-blogs', label: '기술블로그', match: p => startsWithAny(p, ['/tech-blogs', '/news']) },
  { to: '/certifications', label: '취업 준비', menu: 'career', match: p => startsWithAny(p, ['/certifications', '/algo', '/bug-hunt', '/shorts']) },
];

// "취업 준비"를 누르면 펼쳐지는 마이쿠키 안 화면. 칸마다 분야 색과 선 아이콘을 둔다.
// 인적성은 사이트 안 화면 없이 오른쪽 "추천 연습 사이트"에서 바깥 모의고사로 바로 보낸다
const CAREER_GROUPS = [
  { title: '자격증', items: [
    { to: '/certifications', name: '추천 자격증', desc: '시험 달력과 준비 순서', icon: 'medal', tone: 'var(--tone-cert, #2f9a63)' },
  ] },
  { title: '실무 감각', items: [
    { to: '/bug-hunt', name: '버그 찾기', desc: '코드 읽고 원인 찾기', icon: 'bug', tone: 'var(--tone-web, #4f7cf0)' },
  ] },
  { title: '영상으로 보기', items: [
    { to: '/shorts', name: '면접 Shorts', desc: '1분 영상으로 보는 면접 질문', icon: 'play', tone: 'var(--tone-interview, #e0662f)' },
  ] },
];

// "면접"을 누르면 펼쳐지는 면접 공부 화면
const INTERVIEW_GROUPS = [
  { title: '면접 준비', items: [
    { to: '/backend-interview', name: '백엔드 면접 총정리', desc: 'Backend, Infra, AI, CS', icon: 'code', tone: 'var(--tone-ai, #d0458a)' },
    { to: '/web-essentials', name: '웹노트', desc: 'HTTP, 쿠키, 세션, Spring 단골 질문', icon: 'globe', tone: 'var(--tone-web, #4f7cf0)' },
    { to: '/notes', name: 'CS노트', desc: '운영체제, 네트워크, DB, 자료구조', icon: 'book', tone: 'var(--tone-exam, #7a6cf0)' },
    { to: '/interview', name: '면접 공통질문 연습', desc: '자기소개부터 마지막 한마디까지', icon: 'video', tone: 'var(--tone-interview, #e0662f)' },
  ] },
];

// 대기업 인적성 모의고사(링커리어 CBT, 새 탭)
const APTITUDE_SITES = [
  { name: 'SKCT', desc: 'SK 종합역량검사, 링커리어 CBT', href: 'https://cbt.linkareer.com/exam/detail/1231' },
  { name: '삼성 GSAT', desc: '삼성 직무적성검사, 링커리어 CBT', href: 'https://cbt.linkareer.com/exam/detail/1230' },
  { name: 'LG 인적성', desc: 'LG Way Fit Test, 링커리어 CBT', href: 'https://cbt.linkareer.com/exam/detail/1232' },
];

// "코테"를 누르면 헤더 아래에 펼쳐지는 코딩테스트 사이트 바로가기(새 탭)
const CODING_SITES = [
  { name: '백준', desc: '단계별, 알고리즘 분류별 문제', href: 'https://www.acmicpc.net/' },
  { name: '프로그래머스', desc: '기업 코딩테스트 기출, 연습 문제', href: 'https://school.programmers.co.kr/learn/challenges' },
  { name: '코드트리', desc: '커리큘럼 따라 차근차근', href: 'https://www.codetree.ai/' },
  { name: '리트코드', desc: '해외 기업 인터뷰 문제', href: 'https://leetcode.com/problemset/' },
];

// 소유자 전용 화면(/x/…)의 머리말 메뉴. 면접 준비 화면을 한 줄로 모은다
// 실제 보호는 화면의 RoleGate와 서버 권한이 맡고, 메뉴는 소유자 계정에게만 보인다
const isPrivateArea = p => startsWithAny(p.replace(/\/+$/, ''), [PRIVATE_BASE]);
const privateIdOf = p => {
  const code = p.slice(PRIVATE_BASE.length + 1).split('/')[0];
  return code ? decodePrivateId(code) : null;
};
const PRIVATE_NAV = [
  { to: PRIVATE_BASE, label: '면접 준비', match: (p, search) => isPrivateArea(p) && !privateIdOf(p) && new URLSearchParams(search).get('c') !== 'resume' },
  { to: `${PRIVATE_BASE}?c=resume`, label: '이력서 꼬리질문', match: (p, search) => (isPrivateArea(p) && !privateIdOf(p) && new URLSearchParams(search).get('c') === 'resume') || ['resume-deck', 'tech-interview'].includes(privateIdOf(p)) },
  { to: privatePath('study-glossary'), label: '기술 용어집', match: p => privateIdOf(p) === 'study-glossary' },
  { to: privatePath('tech-study'), label: '기술 공부', match: p => privateIdOf(p) === 'tech-study' },
  { to: privatePath('company-interviews'), label: '기업별 면접', match: p => ['company-interviews', 'woorifis'].includes(privateIdOf(p)) },
];

const tokenSnapshot = () => account()?.token || '';

export default function Layout() {
  useEffect(() => installUsageClicks(document, window.location, track), []);
  // 로그인해 있으면 다른 기기에서 푼 기록을 한 번에 받아 둔다(어느 화면으로 들어와도 학습 통계가 맞게)
  useProgressPull();
  // 로그인하지 않았을 때만 머리말에 로그인 버튼을 보여 준다
  const token = useSyncExternalStore(onAccountChange, tokenSnapshot, () => '');
  const signedIn = Boolean(token);
  const assistant = useRef(null);
  const [chatbot, setChatbot] = useState(null);
  useEffect(() => {
    const request = new AbortController();
    api.get('/chatbot/status', { signal: request.signal })
      .then(({ data }) => setChatbot(data)).catch(() => {});
    return () => request.abort();
  }, []);
  const cookieAssistant = chatbot?.enabled ? {
    banks: chatbot.studyBanks,
    openQuestion: (question, opener) => assistant.current?.openQuestion(question, opener),
  } : null;
  const location = useLocation();
  // 소유자 전용 화면에서는 공부 메뉴 대신 취업 준비 메뉴를 보여 준다(권한이 없으면 메뉴를 비운다)
  const privateArea = isPrivateArea(location.pathname);
  const hideStudyNav = privateArea;
  const { roles } = useRoles({ enabled: privateArea });
  const privateNav = privateArea && roles.includes('OWNER');
  const loginOnly = !signedIn && location.pathname === "/account";
  const showFooter = FOOTER_PATHS.some(re => re.test(location.pathname));
  // 펼친 메뉴: null | 'coding'(코테) | 'about'(소개). 한 번에 하나만 연다
  const [openMenu, setOpenMenu] = useState(null);
  const menuRef = useRef(null);
  // 다른 곳을 누르거나 Esc를 누르면 펼친 메뉴를 닫는다
  useEffect(() => {
    if (!openMenu) return undefined;
    const onDown = (e) => { if (!menuRef.current?.contains(e.target) && !e.target.closest?.('.ct-toggle')) setOpenMenu(null); };
    const onKey = (e) => { if (e.key === 'Escape') setOpenMenu(null); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [openMenu]);
  // 첫 화면이 뜨는 동안 잠들어 있던 서버를 깨워 두면 이후 요청이 바로 온다
  useEffect(() => { warmUpBackend(); }, []);

  // 경로 기본값을 먼저 쓰고(레이아웃 효과), 화면 안의 usePageMeta가 그 뒤에 덮어쓴다
  useLayoutEffect(() => { applySeo(location.pathname); }, [location.pathname]);
  useEffect(() => { track('view', location.pathname); }, [location.pathname]);

  return (
    <>
      <header className={`header header--v2${hideStudyNav && !privateNav ? ' header--no-study-nav' : ''}`}>
        <div className="container header-inner">
          <Link to="/" className="logo">
            <img className="logo-cookie" src="/brand-cookie.svg" alt="" width="30" height="30" />
            <span className="logo-title">마이쿠키</span>
          </Link>
          {privateNav && (
            <nav className="nav-links hd2-nav" aria-label="취업 준비 메뉴">
              {PRIVATE_NAV.map(n => {
                const on = n.match(location.pathname, location.search);
                return <Link key={n.label} to={n.to} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>{n.label}</Link>;
              })}
            </nav>
          )}
          {!hideStudyNav && (
            <nav className="nav-links hd2-nav" aria-label="주 메뉴">
              {NAV.map(n => n.menu ? (
                <button key={n.label} type="button" className={`ct-toggle${openMenu === n.menu || n.match(location.pathname) ? ' active' : ''}`}
                  aria-expanded={openMenu === n.menu} aria-controls="ct-panel" onClick={() => setOpenMenu(o => (o === n.menu ? null : n.menu))}>
                  {n.label} <span aria-hidden="true" className="ct-caret">▾</span>
                </button>
              ) : (
                <Link key={n.label} to={n.to} className={n.match(location.pathname) ? 'active' : ''}
                  aria-current={n.match(location.pathname) ? 'page' : undefined}>
                  {n.label}
                </Link>
              ))}
            </nav>
          )}
          <div className="header-right">
            {!signedIn && <Link to="/account#settings" className="header-login">로그인</Link>}
            <HeaderSearch />
            <StudyCount />
            <NotificationBell />
            <MemberMenu />
            <AutoAttend />
            <HeaderSubscribe />
          </div>
        </div>
        {!hideStudyNav && (openMenu === 'career' || openMenu === 'interview') && (
          <div id="ct-panel" className="ct-panel hd2-panel" ref={menuRef}>
            <div className="container cm">
              <nav className="cm-groups" aria-label={openMenu === 'interview' ? '면접 준비하기' : '마이쿠키에서 준비하기'}>
                {(openMenu === 'interview' ? INTERVIEW_GROUPS : CAREER_GROUPS).map(group => (
                  <div key={group.title} className="cm-group">
                    <p className="cm-title">{group.title}</p>
                    {group.items.map(item => (
                      <Link key={item.to} to={item.to} className="cm-item" style={{ '--tone': item.tone }} onClick={() => setOpenMenu(null)}>
                        <span className="cm-icon"><LineIcon name={item.icon} size={18} /></span>
                        <span className="cm-text"><b>{item.name}</b><small>{item.desc}</small></span>
                      </Link>
                    ))}
                  </div>
                ))}
              </nav>
              {openMenu === 'career' && <aside className="cm-out" aria-label="추천 연습 사이트">
                <p className="cm-title">추천 연습 사이트 <small>새 탭에서 열려요</small></p>
                {[{ title: '인적성 모의고사', sites: APTITUDE_SITES }, { title: '코딩테스트', sites: CODING_SITES }].map(part => (
                  <div key={part.title} className="cm-out-part">
                    <span className="cm-out-label">{part.title}</span>
                    <ul>
                      {part.sites.map(site => (
                        <li key={site.name}>
                          <a href={site.href} target="_blank" rel="noopener noreferrer" title={site.desc} onClick={() => setOpenMenu(null)}>
                            {site.name}<span aria-hidden="true">↗</span><span className="sr-only">(새 탭에서 열림)</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </aside>}
            </div>
          </div>
        )}
      </header>

      <main className="container">
        <Suspense fallback={<div className="loading"><div className="loading-spinner" />불러오는 중...</div>}>
          <Outlet context={{ cookieAssistant }} />
          <SplashReady />
        </Suspense>
      </main>
      {!loginOnly && showFooter && <SiteFooter />}

      {!loginOnly && <PromotionAnnouncements />}
      {chatbot?.enabled && <CookieAssistant key={token} ref={assistant} token={token} />}
    </>
  );
}
