import { ReviewQueue } from './SpringAttempts';
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';
import UsageInsights from '../components/UsageInsights';
import AdminDashboard from '../components/AdminDashboard';
import Accounts, { AccountNumbers } from './admin/Accounts';
import AuditLog from './admin/AuditLog';
import Chat from './admin/Chat';
import DailyPracticeStats from './admin/DailyPracticeStats';
import MailFailures from './admin/MailFailures';
import Overview from './admin/Overview';
import PrivateBankGrants from './admin/PrivateBankGrants';
import Reports from './admin/Reports';
import SecurityPanel from './admin/SecurityPanel';
import Solves from './admin/Solves';
import SolutionImport from './admin/SolutionImport';
import { Health, QuickLinks } from './admin/StatusStrip';
import System from './admin/System';
import TierAdjust from './admin/TierAdjust';
import Visitors from './admin/Visitors';
import { LOGIN, adminHeaders, forgetKey, savedKey, storeKey } from './admin/adminKey';
import { fmtClock, pageName } from './admin/format';
import { SysMissing, Tile } from './admin/parts';
import type { AuditRow, ChatRow, DailyPracticeData, MailFailuresData, PublicMetrics, ReportsData, SystemData, UsageData } from './admin/types';
import './AdminPage.css';

// 개발하면서 겪은 기술 문제 기록. 탭을 열 때만 불러온다
const TroubleLog = lazy(() => import('../components/TroubleLog'));

const RANGES = [7, 30, 90];
const AUTO_SECONDS = 60;
const TABS = [['dashboard', '대시보드'], ['insights', '이용 분석'], ['overview', '개요'], ['solves', '풀이'], ['visitors', '방문자'], ['security', '보안, 크롤링'], ['reports', '제보'], ['chat', '채팅'], ['accounts', '계정, 채점'], ['audit', '작업 기록'], ['mail', '메일'], ['system', '시스템'], ['trouble', '트러블슈팅']];

type Back = { to: string; label: string };
const HOME: Back = { to: '/', label: '← 홈으로' };

export default function AdminPage({ back = HOME, viaLogin = false }: { back?: Back; viaLogin?: boolean }) {
  const [metrics, setMetrics] = useState<PublicMetrics | null>(null);
  const [metricsError, setMetricsError] = useState('');
  useEffect(() => {
    let active = true;
    api.get('/public/metrics', { timeout: 180000 })
      .then(res => { if (active) setMetrics(res.data); })
      .catch(() => { if (active) setMetricsError('공개 이용 통계를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.'); });
    return () => { active = false; };
  }, []);
  return <div className="admin-monitor">
    <AdminControls back={back} viaLogin={viaLogin} metrics={metrics} />
    {viaLogin && <><ReviewQueue /><SolutionImport /></>}
    <details className="admin-public-metrics"><summary>서비스 전체 지표 <span>공개 집계 보기</span></summary>
    <section className="page-header" aria-label="공개 이용 통계">
      <h2>서비스 이용 현황</h2>
      <p>관리자 키 없이 확인할 수 있는 전체 집계입니다.</p>
      {metrics ? <>
        <div className="ad-kpis">
          <Tile k="가입 계정" v={metrics.registeredAccounts} unit="개" sub="현재 등록된 계정 수" />
          <Tile k="오늘 방문자" v={metrics.todayVisitors} sub="오늘 0시부터 현재까지, KST" />
          <Tile k="어제 방문자" v={metrics.yesterdayVisitors} sub="집계가 완료된 하루, KST" />
          <Tile k="최근 30일 방문자" v={metrics.visitors30d} sub="기간 내 브라우저 ID 중복 제거" />
          <Tile k="최근 30일 최대 일간 방문자" v={metrics.peakDailyVisitors30d} sub="당일 진행 중 집계 포함" />
          <Tile k="최근 30일 조회수" v={metrics.pageViews30d ?? '–'} unit="회" sub="페이지 조회 이벤트, 반복 조회 포함" />
          <Tile k="누적 조회수" v={metrics.totalPageViews ?? '–'} unit="회" sub="수집된 전체 페이지 조회 이벤트" />
          <Tile k="누적 풀이 완료" v={metrics.totalExamCompletions} unit="건" sub="문항 수가 아닌 풀이 완료 이벤트 수" />
        </div>
        <p className="exam-note">{metrics.from} ~ {metrics.through}, {new Date(metrics.asOf).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} KST 기준. 방문자는 페이지를 조회한 익명 브라우저 ID 기준으로, 가입자 수와 다릅니다. 기기 변경, 브라우저 초기화 시 중복될 수 있으며 자동화 방문이 포함될 수 있습니다.</p>
      </> : <p role="status">{metricsError || '이용 통계를 불러오는 중입니다.'}</p>}
    </section>
    </details>
  </div>;
}

function AdminControls({ back, viaLogin, metrics }: { back: Back; viaLogin: boolean; metrics: PublicMetrics | null }) {
  const [key, setKey] = useState(() => (viaLogin ? LOGIN : savedKey()));
  const [input, setInput] = useState('');
  const [days, setDays] = useState(30);
  // ?tab=trouble 처럼 주소로 바로 열 탭을 고를 수 있다
  const [params] = useSearchParams();
  const [tab, setTab] = useState(() => (TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'dashboard'));
  const [auto, setAuto] = useState(false);
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<UsageData | null>(null);
  const [sys, setSys] = useState<SystemData | null>(null);
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [chat, setChat] = useState<ChatRow[] | null>(null);
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [mailFailures, setMailFailures] = useState<MailFailuresData | null>(null);
  const [dailyStats, setDailyStats] = useState<DailyPracticeData | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(() => viaLogin || !!savedKey());

  useEffect(() => {
    if (!key) return;
    let stale = false;
    const options = { headers: adminHeaders(key), timeout: 180000 };
    // 계정·시스템 조회는 실패해도 이용 현황은 그대로 보여 준다
    api.get('/admin/system', options)
      .then(res => { if (!stale) setSys(res.data); })
      .catch(() => { if (!stale) setSys(null); });
    api.get('/admin/reports', options)
      .then(res => { if (!stale) setReports(res.data); })
      .catch(() => { if (!stale) setReports(null); });
    api.get('/admin/audit', options)
      .then(res => { if (!stale) setAudit(res.data); })
      .catch(() => { if (!stale) setAudit(null); });
    api.get('/admin/mail-failures', options)
      .then(res => { if (!stale) setMailFailures(res.data); })
      .catch(() => { if (!stale) setMailFailures(null); });
    api.get('/admin/daily-practice', options)
      .then(res => { if (!stale) setDailyStats(res.data); })
      .catch(() => { if (!stale) setDailyStats(null); });
    api.get('/admin/lounge/messages', options)
      .then(res => { if (!stale) setChat(res.data); })
      .catch(() => { if (!stale) setChat(null); });
    api.get('/admin/usage', { ...options, params: { days } })
      .then(res => { if (!stale) { setData(res.data); setUpdatedAt(new Date()); setError(''); } })
      .catch(err => {
        if (stale) return;
        const status = err.response?.status;
        if (status === 401 && key === LOGIN) {
          setError('관리자 권한이 없거나 로그인이 만료되었어요. 관리자 계정으로 다시 로그인해 주세요.');
        } else if (status === 401) {
          forgetKey();
          setKey('');
          setData(null);
          setSys(null);
          setReports(null);
          setChat(null);
          setError('관리자 키가 올바르지 않습니다.');
        } else if (status === 503) {
          setError('서버의 ADMIN_KEY 설정을 확인해 주세요. 관리자 키는 32자 이상의 무작위 값이어야 합니다.');
        } else {
          setError('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        }
      })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [key, days, tick]);

  useEffect(() => {
    if (!auto || !key) return;
    const id = setInterval(() => setTick(t => t + 1), AUTO_SECONDS * 1000);
    return () => clearInterval(id);
  }, [auto, key]);

  const begin = () => { setLoading(true); setError(''); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = input.trim();
    if (!v) return;
    storeKey(v);
    begin();
    setKey(v);
    setInput('');
  };

  const logout = () => {
    forgetKey();
    setKey('');
    setData(null);
    setSys(null);
    setReports(null);
    setChat(null);
    setAuto(false);
  };

  if (!key) {
    return (
      <div className="fade-in">
        <div className="page-header">
          <Link to={back.to} className="back-link">{back.label}</Link>
          <h1>관리자</h1>
          <p>모니터링 화면을 보려면 서버 관리자 키를 입력하세요. 이 기기에서는 한 번만 입력하면 됩니다.</p>
        </div>
        <form className="admin-login" onSubmit={submit}>
          <input type="password" value={input} onChange={e => setInput(e.target.value)} placeholder="관리자 키" autoFocus autoComplete="off" />
          <button type="submit" className="exam-btn primary">확인</button>
        </form>
        {error && <p className="admin-error">{error}</p>}
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="page-header exam-page-header admin-hero">
        <Link to={back.to} className="back-link">{back.label}</Link>
        <div className="admin-hero-heading">
          <span className="admin-eyebrow">ADMIN CONSOLE</span>
          <h1>관리자 모니터링</h1>
          <p>익명 방문자 ID 기준, 한국 시간, 관리자 화면 열람은 집계에서 제외</p>
          {typeof data?.all?.views === 'number' && <p className="admin-total-views">
            전체 조회수 <strong>{data.all.views.toLocaleString('ko-KR')}회</strong>
            <span>전체 기간, 반복 조회 포함</span>
          </p>}
        </div>
        <div className="exam-toplinks admin-toolbar" role="group" aria-label="조회 기간과 갱신">
          {RANGES.map(r => <button key={r} type="button" aria-pressed={days === r} className={days === r ? 'on' : ''} onClick={() => { if (r !== days) { begin(); setDays(r); } }}>최근 {r}일</button>)}
          <button type="button" onClick={() => { begin(); setTick(t => t + 1); }}>{loading ? '불러오는 중' : '새로고침'}</button>
          <button type="button" aria-pressed={auto} className={auto ? 'on' : ''} onClick={() => setAuto(a => !a)}>자동 {auto ? '켜짐' : '꺼짐'}</button>
          {key !== LOGIN && <button type="button" onClick={logout}>이 기기에서 키 지우기</button>}
        </div>
        <p className="admin-refresh-status" role="status">
          {loading ? '자료를 불러오는 중입니다.' : updatedAt ? `${fmtClock(updatedAt)} 갱신` : '자료를 갱신하지 못했습니다.'}
          {auto && `, ${AUTO_SECONDS}초마다 자동 갱신`}
        </p>
      </div>

      {error && <p className="admin-error">{error}</p>}
      {loading && !data && <div className="loading"><div className="loading-spinner" />불러오는 중…</div>}

      {data && (
        <>
          <div className="admin-workspace"><nav className="admin-navigation" aria-label="모니터링 메뉴"><span className="admin-nav-label">모니터링</span>
            {TABS.map(([k, name]) => (
              <button key={k} type="button" aria-pressed={tab === k} className={`admin-menu-button${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}>
                {name}{k === 'reports' && reports?.open ? ` ${reports.open}` : ''}{k === 'mail' && mailFailures?.last24h ? ` ${mailFailures.last24h}` : ''}
              </button>
            ))}
          </nav><div className="admin-workspace-main">
          <div className="admin-status-strip"><Health sys={sys} />
          <QuickLinks links={sys?.links} /></div><div className="admin-tab-content ad" aria-busy={loading}>
          {tab === 'dashboard' && <AdminDashboard data={data} metrics={metrics} sys={sys} reports={reports} pageName={pageName} onOpen={setTab} />}
          {tab === 'insights' && <UsageInsights data={data} reports={reports} onReports={() => setTab('reports')} />}
          {tab === 'overview' && <Overview data={data} sys={sys} />}
          {tab === 'solves' && <Solves data={data} />}
          {tab === 'visitors' && <Visitors data={data} />}
          {tab === 'security' && <SecurityPanel adminKey={key} revision={tick} />}
          {tab === 'reports' && (reports
            ? <Reports reports={reports} adminKey={key} onChange={setReports} />
            : <p className="exam-note">제보 정보를 불러오지 못했습니다. 백엔드 배포가 끝난 뒤 새로고침해 주세요.</p>)}
          {tab === 'chat' && (chat
            ? <Chat chat={chat} adminKey={key} onChange={setChat} />
            : <p className="exam-note">채팅 글을 불러오지 못했습니다. 백엔드 배포가 끝난 뒤 새로고침해 주세요.</p>)}
          {tab === 'accounts' && <>
            {sys && <AccountNumbers sys={sys} />}
            <div className="ad-cols"><PrivateBankGrants adminKey={key} /><TierAdjust adminKey={key} /></div>
            {sys ? <Accounts sys={sys} /> : <SysMissing />}
          </>}
          {tab === 'audit' && (audit ? <AuditLog rows={audit} /> : <p className="exam-note">작업 기록을 불러오지 못했습니다. 백엔드 배포가 끝난 뒤 새로고침해 주세요.</p>)}
          {tab === 'mail' && dailyStats && <DailyPracticeStats data={dailyStats} />}
          {tab === 'mail' && (mailFailures ? <MailFailures data={mailFailures} /> : <p className="exam-note">메일 발송 현황을 불러오지 못했습니다. 백엔드 배포가 끝난 뒤 새로고침해 주세요.</p>)}
          {tab === 'trouble' && <Suspense fallback={<p role="status">기록을 불러오는 중…</p>}><TroubleLog /></Suspense>}
          {tab === 'system' && (sys ? <System sys={sys} events={data.server.events} /> : <SysMissing />)}
          </div></div></div>
        </>
      )}
    </div>
  );
}
