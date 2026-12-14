import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { account, changeNickname, changePassword, emailStatus, onAccountChange, passwordStatus, requestEmailVerification, requestPasswordReset, signIn, signOut } from '../sync';
import { useRecordsVersion } from '../hooks/useExamProgress';
import { loadAccountRecords } from '../accountRecords';
import SocialLogin from '../components/SocialLogin';
import { buildAccountRetry } from '../accountRetry';
import './AccountPage.css';
import ProfileCard, { ProfileAvatar } from '../components/ProfileCard';
import { TIER_COLORS, TIER_FRAMES, TIER_THEMES, themeOf } from '../profileLook';
import ProfileEditor from '../components/ProfileEditor';
import FriendUpdateDialog from '../components/FriendUpdateDialog';
import LineIcon from '../components/LineIcon';
import TierBadge from '../components/TierBadge';
import { membershipHeaders, TIER_NAMES, useMembership } from '../membership';
import { isUnlocked } from '../data/profileOptions';
import { useProfileData } from '../myProfileData';
import { savedNickname } from '../nickname';
import api from '../api';

const snapshot = () => account() ? `${account().token}:${account().nickname}` : '';
const friendUpdateEnabled = import.meta.env.VITE_FRIEND_UPDATE_ENABLED === 'true';

// 내 계정 화면의 왼쪽 메뉴. 주소 뒤 #으로 고른 메뉴를 기억해 다른 화면의 "계정 설정" 링크(#settings)도 그대로 쓴다
const VIEWS = [
  { key: 'overview', hash: '', label: '한눈에 보기', icon: 'home' },
  { key: 'customize', hash: '#customize', label: '프로필 꾸미기', icon: 'palette' },
  { key: 'settings', hash: '#settings', label: '계정과 보안', icon: 'lock' },
  { key: 'records', hash: '#records', label: '내 학습', icon: 'chart' },
];
const viewOf = hash => VIEWS.find(v => v.hash && v.hash === hash) || VIEWS[0];
const toDraft = profile => ({ avatar: profile.avatar, bio: profile.bio || '', goal: profile.goal || '', interests: [...profile.interests], theme: profile.theme, frame: profile.frame });
const sameDraft = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function AccountPage() {
  const token = useSyncExternalStore(onAccountChange, snapshot, () => '');
  const location = useLocation();
  // 비밀번호를 바꾸면 토큰만 새로 받으므로 계정이 같으면 화면 상태(안내 문구)를 유지한다
  const openForgot = new URLSearchParams(location.search).get('forgot') === '1';
  return <AccountDashboard key={`${token ? account()?.id : ''}:${openForgot}`} user={token ? account() : null} openForgot={openForgot} />;
}

function AccountDashboard({ user, openForgot }: { user?; openForgot? }) {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [forgot, setForgot] = useState({ open: openForgot, email: '' });
  const [authBusy, setAuthBusy] = useState(false);
  const [message, setMessage] = useState('');
  // 새 가입은 간편 로그인으로만 받는다. 여기서는 이미 있는 계정만 닉네임 또는 인증한 이메일로 로그인한다
  async function authenticate() {
    setAuthBusy(true); setMessage('');
    // 로그인에 성공하면 첫 화면(메인)으로 보낸다
    try { await signIn('login', form.identifier.trim(), form.password); navigate('/', { replace: true }); }
    catch (error) { setMessage(error?.response?.data?.error || '로그인하지 못했습니다. 입력 내용과 서버 연결을 확인해 주세요.'); }
    finally { setAuthBusy(false); }
  }
  async function run(action, done) {
    setAuthBusy(true); setMessage('');
    try { await action(); setMessage(done); }
    catch (error) { setMessage(error?.response?.data?.error || '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'); }
    finally { setAuthBusy(false); }
  }
  if (user) return <MyPage user={user} />;
  // 로그인하지 않아도 이 브라우저에 쌓인 학습 기록은 볼 수 있다(예전 /stats도 여기로 온다)
  if (hash === '#records') return <GuestLearning />;
  return <div className="account-page fade-in">
    <section className="account-auth" id="settings" tabIndex={-1}>
      <div className="auth-card">
        {forgot.open ? <>
          <h2 className="auth-title">비밀번호 찾기</h2>
          <p className="auth-sub">계정에 등록한 이메일로 재설정 링크를 보내 드려요.</p>
          <form className="auth-form" onSubmit={e => {
            e.preventDefault();
            run(() => requestPasswordReset(forgot.email.trim()), '입력한 주소로 등록된 계정이 있으면 재설정 메일을 보냈습니다. 메일함을 확인해 주세요.');
          }}>
            <label className="auth-field"><span>이메일</span>
              <input type="email" placeholder="you@example.com" autoComplete="email" maxLength={254} disabled={authBusy} value={forgot.email} onChange={e => setForgot({ ...forgot, email: e.target.value })} />
            </label>
            <button className="auth-submit" disabled={authBusy || !forgot.email.trim()}>{authBusy ? '보내는 중…' : '재설정 메일 받기'}</button>
          </form>
          <p className="auth-note">이메일을 등록하지 않았다면 연결해 둔 소셜 계정으로 로그인한 뒤 내 계정에서 비밀번호를 바꿀 수 있어요.</p>
          <div className="auth-links"><button type="button" onClick={() => { setForgot({ open: false, email: '' }); setMessage(''); }}>← 로그인으로 돌아가기</button></div>
        </> : <>
          <h2 className="auth-title">로그인</h2>
          <SocialLogin user={null} />
          <form className="auth-form" onSubmit={e => { e.preventDefault(); authenticate(); }}>
            <label className="auth-field"><span>닉네임 또는 이메일</span>
              <input aria-label="로그인 닉네임 또는 이메일" autoComplete="username" maxLength={254} value={form.identifier} onChange={e => setForm({ ...form, identifier: e.target.value })} />
            </label>
            <label className="auth-field"><span>비밀번호</span>
              <input aria-label="로그인 비밀번호" type="password" autoComplete="current-password" maxLength={72} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
            </label>
            <button className="auth-submit" disabled={authBusy || !form.identifier.trim() || !form.password}>{authBusy ? '잠시만요…' : '로그인'}</button>
          </form>
          <p className="auth-note">이메일은 내 계정에서 인증을 마친 주소만 쓸 수 있어요.</p>
          <div className="auth-links">
            <button type="button" onClick={() => { setForgot({ open: true, email: '' }); setMessage(''); }}>비밀번호 찾기</button>
          </div>
        </>}
        {message && <p className="auth-message" role="alert">{message}</p>}
      </div>
    </section>
  </div>;
}

// 로그인한 뒤의 내 계정: 왼쪽에 프로필과 메뉴, 오른쪽에 고른 메뉴의 내용
function MyPage({ user }: { user? }) {
  const location = useLocation();
  const view = viewOf(location.hash);
  const tierStatus = useMembership(0);
  const m = tierStatus?.membership;
  const { profile, save } = useProfileData(user);
  const [badges, setBadges] = useState({ loading: true, values: [], error: false });
  const [result, setResult] = useState({ records: {}, failed: [] });
  const [loading, setLoading] = useState(true);
  const [hasPassword, setHasPassword] = useState(true);
  const [emailInfo, setEmailInfo] = useState({ email: '', mailEnabled: true });
  const [shareOpen, setShareOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  // 위에 붙은 사이트 머리글 높이(휴대폰은 메뉴 줄까지 두 줄)를 재서, 따라 내려오는 미리보기와 왼쪽 영역이 그 아래에 붙게 한다
  const rootRef = useRef(null);
  useEffect(() => {
    const header = typeof document === 'undefined' ? null : document.querySelector?.('header');
    const root = rootRef.current;
    if (!header || !root || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => root.style.setProperty('--mypage-top', `${Math.round(header.getBoundingClientRect().height)}px`));
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/profile/badges', { headers: membershipHeaders(), signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setBadges({ loading: false, values: Array.isArray(data) ? data : [], error: false }); })
      .catch(() => { if (!controller.signal.aborted) setBadges({ loading: false, values: [], error: true }); });
    loadAccountRecords(user, controller.signal).then(next => {
      if (!controller.signal.aborted) { setResult(next); setLoading(false); }
    });
    return () => controller.abort();
  }, [user]);
  useEffect(() => {
    let alive = true;
    passwordStatus().then(value => { if (alive) setHasPassword(value); }).catch(() => {});
    emailStatus().then(value => { if (alive) setEmailInfo(value); }).catch(() => {});
    return () => { alive = false; };
  }, [user.token]);
  // 메뉴를 바꾸면 내용 맨 위로 올린다(다른 화면에서 #settings로 들어와도 같다)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const main = document.getElementById?.('mypage-main');
    if (!main) return;
    if (location.hash) main.scrollIntoView?.({ block: 'start' });
    main.focus?.({ preventScroll: true });
  }, [location.hash, location.key]);

  const retryCount = result.failed.length ? 0 : buildAccountRetry(result.records).company.questions.length;
  const editing = draft || toDraft(profile);
  const dirty = !!draft && !sameDraft(draft, toDraft(profile));
  const updateDraft = fn => setDraft(d => fn(d || toDraft(profile)));
  const saveProfile = async () => {
    setProfileBusy(true); setProfileMessage('');
    try { await save(editing); setDraft(null); setProfileMessage('프로필을 저장했어요.'); }
    catch (error) { setProfileMessage(error?.response?.data?.error || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'); }
    finally { setProfileBusy(false); }
  };
  const tierName = m ? (m.tierName || TIER_NAMES[m.tier]) : null;
  const theme = themeOf(profile);

  return <div className="account-page mypage fade-in" ref={rootRef}>
    <h1 className="sr-only">내 계정</h1>
    <aside className="mypage-side" aria-label="내 프로필 요약" style={{ '--profile-accent': theme.color, '--tier-color': TIER_COLORS[m?.tier] || TIER_COLORS.BRONZE }}>
      <div className="mypage-who">
        <div className="mypage-avatar">
          <ProfileAvatar user={user} profile={profile} />
          <Link to={{ hash: '#customize' }} className="mypage-avatar-edit" aria-label="프로필 꾸미기"><LineIcon name="pencil" size={14} /></Link>
        </div>
        <div className="mypage-who-text">
          <strong className="mypage-name">{user.nickname}</strong>
          {tierName && <span className="profile-tier-name">{tierName}</span>}
          <p className={`mypage-bio${profile.bio ? '' : ' is-empty'}`}>{profile.bio || '한 줄 소개가 아직 없어요'}</p>
        </div>
      </div>
      {friendUpdateEnabled && <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm mypage-share" aria-haspopup="dialog" onClick={() => setShareOpen(true)}>
        <LineIcon name="send" size={16} /> 근황 공유
      </button>}
      <nav className="mypage-nav" aria-label="내 계정 메뉴">
        {VIEWS.map(v => <Link key={v.key} to={{ hash: v.hash }} aria-current={view.key === v.key ? 'page' : undefined}>
          <LineIcon name={v.icon} size={18} />{v.label}
        </Link>)}
      </nav>
      <button type="button" className="mypage-logout" onClick={() => signOut()}><LineIcon name="logout" size={16} /> 로그아웃</button>
    </aside>
    {friendUpdateEnabled && shareOpen && <FriendUpdateDialog onClose={() => setShareOpen(false)} />}

    <div className="mypage-main" id="mypage-main" tabIndex={-1}>
      <h2 className="mypage-title">{view.label}</h2>
      {view.key === 'overview' && <Overview user={user} profile={profile} m={m} tierName={tierName} badges={badges}
        hasPassword={hasPassword} emailInfo={emailInfo} retryCount={retryCount} loading={loading} />}
      {view.key === 'customize' && <div className="mypage-customize" style={{ '--profile-accent': themeOf(editing).color, '--profile-soft': `color-mix(in srgb, ${themeOf(editing).color} 13%, transparent)` }}>
        <div className="mypage-preview">
          <p className="mypage-preview-label">미리보기 <span>다른 사람에게 이렇게 보여요</span></p>
          <ProfileCard user={user} profile={{ ...profile, ...editing }} tier={tierStatus} compact label="프로필 미리보기" />
        </div>
        <ProfileEditor user={user} tier={m?.tier} owned={profile.owned || []} draft={editing} setDraft={updateDraft}
          busy={profileBusy} dirty={dirty} onSave={saveProfile} onReset={() => { setDraft(null); setProfileMessage(''); }} message={profileMessage} />
      </div>}
      {view.key === 'settings' && <AccountSettings key={location.key} user={user} initialRow={location.state?.row}
        hasPassword={hasPassword} emailInfo={emailInfo} />}
      {view.key === 'records' && <MyLearning user={user} m={m} tierName={tierName} tierError={tierStatus?.error} retryCount={retryCount} loading={loading} />}
    </div>
  </div>;
}

function GuestLearning() {
  const { membership, error } = useMembership(0) || {};
  const tierName = membership ? (membership.tierName || TIER_NAMES[membership.tier]) : null;
  return <div className="account-page mylearn-guest fade-in">
    <div className="mypage-main">
      <h1 className="mypage-title">내 학습</h1>
      <section className="mypage-card mylearn-login">
        <p>지금은 이 브라우저에만 저장돼요. 로그인하면 여러 기기에서 이어져요.</p>
        <Link className="ds-btn ds-btn--primary ds-btn--sm" to="/account">로그인</Link>
      </section>
      <MyLearning user={null} m={membership} tierName={tierName} tierError={error} retryCount={0} loading={false} />
    </div>
  </div>;
}

function MyPageSection({ title, to, children, body }: { title?; to?; children?; body? }) {
  return <section className="mypage-card mypage-section">
    <header className="mypage-section-head">
      <h3>{title}</h3>
      {to && <Link to={to} aria-label={`${title} 자세히 보기`}><LineIcon name="chevron" size={18} /></Link>}
    </header>
    {body || <ul className="mypage-rows">{children}</ul>}
  </section>;
}

const ago = t => {
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h}시간 전` : `${Math.round(h / 24)}일 전`;
};

// 내 학습: 예전 /stats 화면을 내 계정 안으로 옮겼다. 이 기기에 쌓인 풀이 기록을 읽어 요약, 약한 주제, 최근 푼 문제를 보여 준다.
// 문제 데이터가 커서 이 메뉴를 열 때 불러온다
function MyLearning({ user, m, tierName, tierError, retryCount, loading }: { user?; m?; tierName?; tierError?; retryCount?; loading? }) {
  const [state, setState] = useState(null);
  // 다른 기기 기록을 받아 합치면 다시 센다
  const records = useRecordsVersion();
  useEffect(() => {
    let alive = true;
    import('../learningStats').then(mod => { if (alive) setState({ data: mod.collectLearning(user), notesTotal: mod.NOTES_TOTAL }); })
      .catch(() => { if (alive) setState({ failed: true }); });
    return () => { alive = false; };
  }, [user, records]);
  const data = state?.data;
  const pct = m?.nextThreshold ? Math.min(100, Math.round(m.solvedCount / m.nextThreshold * 100)) : 100;
  const notesPct = data && state.notesTotal ? Math.round(data.notesDone / state.notesTotal * 100) : 0;
  return <>
    <section className="mypage-card mylearn-summary" aria-label="학습 요약">
      <div className="mylearn-tier">
        <div className="mylearn-tier-top">
          <span className="mylearn-label">내 등급</span>
          {m ? <b><TierBadge tier={m.tier} division={m.division} /> {tierName}</b> : <b className="is-muted">{tierError ? '등급을 확인할 수 없어요' : '불러오는 중…'}</b>}
        </div>
        {m && <>
          <span className="mylearn-bar" role="img" aria-label={`다음 등급까지 ${pct}%`}><i style={{ width: `${Math.max(pct, 2)}%` }} /></span>
          <small>{m.nextThreshold == null ? '최고 등급이에요' : `${m.nextTierName || TIER_NAMES[m.nextTier] || '다음 등급'}까지 ${m.remaining.toLocaleString()}문제`}</small>
        </>}
      </div>
      <dl className="mylearn-stats">
        <div><dt>연속 학습</dt><dd>{data ? data.streak : '–'}<em>일</em></dd></div>
        <div><dt>이번 주</dt><dd>{data ? data.week : '–'}<em>문제</em></dd></div>
        <div><dt>정답률</dt><dd>{data?.rate ?? '–'}{data?.rate != null && <em>%</em>}</dd></div>
      </dl>
    </section>

    <MyPageSection title="약한 주제" to="/weak" body={<div className="mylearn-body">
      {!data ? <p className="mylearn-empty">{state?.failed ? '기록을 불러오지 못했어요' : '기록을 불러오는 중…'}</p>
        : data.weak.length ? data.weak.map(a => <div key={a.name} className="mylearn-meter">
          <span>{a.name}</span>
          <span className="mylearn-bar" role="img" aria-label={`정답률 ${a.rate}%`}><i style={{ width: `${Math.max(a.rate, 3)}%` }} data-low={a.rate < 60 || undefined} /></span>
          <b>{a.rate}%</b>
        </div>)
        : <p className="mylearn-empty">주제마다 3문제 이상 풀면 약한 주제를 알려 드려요.</p>}
    </div>} />

    <MyPageSection title="최근 푼 문제" body={data?.recent.length
      ? <ul className="mypage-rows mylearn-recent">{data.recent.map(r => <li key={r.id} className="mypage-row">
        <div className="mypage-row-line">
          <span className={`mylearn-dot${r.ok ? ' ok' : ''}`} role="img" aria-label={r.ok ? '정답' : '오답'} />
          <span className="mylearn-recent-title">{r.title}</span>
          <small>{r.bank}, {ago(r.at)}</small>
        </div>
      </li>)}</ul>
      : <div className="mylearn-body mylearn-empty-cta">
        <p className="mylearn-empty">{data ? '아직 푼 문제가 없어요.' : '기록을 불러오는 중…'}</p>
        {data && <Link className="ds-btn ds-btn--primary ds-btn--sm" to="/exam">문제 풀러 가기</Link>}
      </div>} />

    <MyPageSection title="이어서 하기">
      {retryCount > 0
        ? <Row icon="retry" label="오답 다시 풀기" value={`계정에 남은 오답 ${retryCount}문제`} action={<Link className="mypage-row-btn is-accent" to="/account/retry">풀기</Link>} />
        : <Row icon="retry" label="오답노트" value={loading ? '기록을 불러오는 중…' : data?.wrongOpen ? `아직 못 맞힌 문제 ${data.wrongOpen}개` : '틀린 문제 모아 보기'} action={<Link className="mypage-row-btn" to="/weak">보기</Link>} />}
      <Row icon="book" label="전공노트" value={data ? `${data.notesDone} / ${state.notesTotal}개 복습, ${notesPct}%` : '진도를 불러오는 중…'} action={<Link className="mypage-row-btn" to="/notes">복습</Link>} />
      <Row icon="medal" label="포인트 상점" value="모은 포인트로 꾸미기 아이템 사기" action={<Link className="mypage-row-btn" to="/shop">보기</Link>} />
    </MyPageSection>
  </>;
}

function Row({ icon, label, value, action, children }: { icon?; label?; value?; action?; children? }) {
  return <li className="mypage-row">
    <div className="mypage-row-line">
      <LineIcon name={icon} size={18} className="mypage-row-icon" />
      <span className="mypage-row-label">{label}</span>
      <span className="mypage-row-value">{value}</span>
      {action}
    </div>
    {children}
  </li>;
}

function Overview({ user, profile, m, tierName, badges, hasPassword, emailInfo, retryCount, loading }: { user?; profile?; m?; tierName?; badges?; hasPassword?; emailInfo?; retryCount?; loading? }) {
  const toSettings = () => ({ pathname: '/account', hash: '#settings' });
  const themes = TIER_THEMES.filter(t => isUnlocked(t.minTier, m?.tier)).length;
  const frames = TIER_FRAMES.filter(f => f.key !== 'none' && isUnlocked(f.minTier, m?.tier)).length;
  return <>
    <MyPageSection title="내 프로필" to={{ hash: '#customize' }}>
      <Row icon="user" label="닉네임" value={user.nickname} action={<Link className="mypage-row-btn" to={toSettings()} state={{ row: 'nickname' }}>변경</Link>} />
      <Row icon="message" label="한 줄 소개" value={profile.bio || '아직 없어요'} action={<Link className="mypage-row-btn" to={{ hash: '#customize' }}>수정</Link>} />
      <Row icon="palette" label="프로필 꾸미기" value={`테마 ${themes}개, 테두리 ${frames}개를 쓸 수 있어요`} action={<Link className="mypage-row-btn is-accent" to={{ hash: '#customize' }}>꾸미기</Link>} />
      <Row icon="medal" label="교육생 배지" value={badges.loading ? '불러오는 중…' : badges.error ? '배지를 불러오지 못했어요' : badges.values.length ? badges.values.map(b => b.name).join(', ') : '부여된 배지가 없어요'} />
    </MyPageSection>
    <MyPageSection title="계정과 보안" to={{ hash: '#settings' }}>
      <Row icon="lock" label="비밀번호" value={hasPassword ? '설정됨' : '아직 없어요'} action={<Link className="mypage-row-btn" to={toSettings()} state={{ row: 'password' }}>{hasPassword ? '변경' : '만들기'}</Link>} />
      <Row icon="mail" label="비밀번호 찾기 이메일" value={emailInfo.email || '등록 안 됨'} action={<Link className="mypage-row-btn" to={toSettings()} state={{ row: 'email' }}>{emailInfo.email ? '변경' : '등록'}</Link>} />
      <Row icon="link" label="간편 로그인" value="소셜 계정 연결" action={<Link className="mypage-row-btn" to={toSettings()} state={{ row: 'social' }}>관리</Link>} />
    </MyPageSection>
    <MyPageSection title="내 학습" to={{ hash: '#records' }}>
      <Row icon="medal" label="등급" value={!m ? '등급을 불러오는 중…' : m.nextThreshold == null ? `${tierName}, 최고 등급` : `${tierName}, 다음 단계까지 ${m.remaining.toLocaleString()}문제`} action={<Link className="mypage-row-btn" to={{ hash: '#records' }}>보기</Link>} />
      <Row icon="chart" label="풀이 기록" value={m ? `누적 ${m.solvedCount.toLocaleString()}문제` : '약한 주제와 최근 푼 문제'} action={<Link className="mypage-row-btn" to={{ hash: '#records' }}>보기</Link>} />
      {retryCount > 0
        ? <Row icon="retry" label="오답 다시 풀기" value={`계정에 남은 오답 ${retryCount}문제`} action={<Link className="mypage-row-btn" to="/account/retry">풀기</Link>} />
        : <Row icon="retry" label="오답노트" value={loading ? '기록을 불러오는 중…' : '틀린 문제 모아 보기'} action={<Link className="mypage-row-btn" to="/weak">보기</Link>} />}
    </MyPageSection>
  </>;
}

// 계정과 보안: 줄마다 오른쪽 버튼을 누르면 그 자리에서 입력 칸이 펼쳐진다
function AccountSettings({ user, initialRow, hasPassword, emailInfo }: { user?; initialRow?; hasPassword?; emailInfo? }) {
  const [open, setOpen] = useState(initialRow || null);
  const [nicknameDraft, setNicknameDraft] = useState(user?.nickname || savedNickname());
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  // 새로 정하는 비밀번호만 8자 이상(기존 비밀번호는 짧아도 로그인된다)
  const nextValid = passwords.next.trim().length >= 8 && new TextEncoder().encode(passwords.next.trim()).length <= 72;
  const [emailForm, setEmailForm] = useState({ email: '', current: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(action, done) {
    setBusy(true); setMessage('');
    try { await action(); setMessage(done); return true; }
    catch (error) { setMessage(error?.response?.data?.error || '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'); return false; }
    finally { setBusy(false); }
  }
  async function submitPassword() {
    if (!nextValid || passwords.next !== passwords.confirm) return;
    const ok = await run(() => changePassword(passwords.current, passwords.next), '비밀번호를 변경했습니다. 다른 기기에서는 다시 로그인해 주세요.');
    if (ok) setPasswords({ current: '', next: '', confirm: '' });
  }
  const toggle = key => ({
    type: 'button' as const, className: 'mypage-row-btn', 'aria-expanded': open === key, 'aria-controls': `settings-${key}`,
    onClick: () => { setOpen(o => (o === key ? null : key)); setMessage(''); },
  });
  return <MyPageSection title="로그인 정보">
    <Row icon="user" label="닉네임" value={user.nickname} action={<button {...toggle('nickname')}>{open === 'nickname' ? '닫기' : '변경'}</button>}>
      {open === 'nickname' && <form id="settings-nickname" className="mypage-row-form" onSubmit={e => {
        e.preventDefault();
        run(() => changeNickname(nicknameDraft.trim()), '닉네임을 변경했습니다. 다음 로그인부터 새 닉네임을 사용해 주세요.');
      }}>
        <input aria-label="새 닉네임" maxLength={20} value={nicknameDraft} onChange={e => setNicknameDraft(e.target.value)} />
        <button className="ds-btn ds-btn--primary ds-btn--sm" disabled={busy || !nicknameDraft.trim() || nicknameDraft.trim() === user.nickname}>닉네임 변경</button>
      </form>}
    </Row>
    <Row icon="lock" label="비밀번호" value={hasPassword ? '설정됨' : '아직 없어요'} action={<button {...toggle('password')}>{open === 'password' ? '닫기' : hasPassword ? '변경' : '만들기'}</button>}>
      {open === 'password' && <form id="settings-password" className="mypage-row-form account-password-form" onSubmit={e => { e.preventDefault(); submitPassword(); }}>
        <input type="text" hidden readOnly autoComplete="username" value={user.nickname} />
        {hasPassword && <input aria-label="현재 비밀번호" type="password" placeholder="현재 비밀번호" autoComplete="current-password" maxLength={72} disabled={busy} value={passwords.current} onChange={e => setPasswords({ ...passwords, current: e.target.value })} />}
        <input aria-label="새 비밀번호" type="password" placeholder={hasPassword ? '새 비밀번호' : '로그인용 비밀번호 정하기'} autoComplete="new-password" maxLength={72} disabled={busy} value={passwords.next} onChange={e => setPasswords({ ...passwords, next: e.target.value })} />
        <input aria-label="새 비밀번호 확인" type="password" placeholder="새 비밀번호 한 번 더" autoComplete="new-password" maxLength={72} disabled={busy} value={passwords.confirm} onChange={e => setPasswords({ ...passwords, confirm: e.target.value })} />
        {passwords.next && !nextValid && <p className="account-hint">새 비밀번호는 8자 이상, 최대 72바이트로 정해 주세요.</p>}
        {passwords.confirm && passwords.next !== passwords.confirm && <p role="alert" className="account-hint">두 비밀번호가 다릅니다.</p>}
        <button className="ds-btn ds-btn--primary ds-btn--sm" disabled={busy || (hasPassword && !passwords.current) || !nextValid || passwords.next !== passwords.confirm}>비밀번호 변경</button>
      </form>}
    </Row>
    <Row icon="mail" label="비밀번호 찾기 이메일" value={emailInfo.email || '등록 안 됨'} action={<button {...toggle('email')}>{open === 'email' ? '닫기' : emailInfo.email ? '변경' : '등록'}</button>}>
      {open === 'email' && <div id="settings-email" className="mypage-row-panel">
        <p className="account-hint">이메일을 등록해 두면 비밀번호를 잊었을 때 재설정 메일을 받을 수 있어요.</p>
        <form className="mypage-row-form" onSubmit={e => {
          e.preventDefault();
          const email = emailForm.email.trim();
          run(async () => { await requestEmailVerification(email, emailForm.current); setEmailForm({ email: '', current: '' }); },
            `${email}로 인증 메일을 보냈습니다. 메일의 링크를 눌러야 등록이 끝나요.`);
        }}>
          <input aria-label="이메일" type="email" placeholder={emailInfo.email ? '바꿀 이메일' : '이메일'} autoComplete="email" maxLength={254} disabled={busy} value={emailForm.email} onChange={e => setEmailForm({ ...emailForm, email: e.target.value })} />
          {hasPassword && <input aria-label="이메일 등록용 현재 비밀번호" type="password" placeholder="현재 비밀번호" autoComplete="current-password" maxLength={72} disabled={busy} value={emailForm.current} onChange={e => setEmailForm({ ...emailForm, current: e.target.value })} />}
          <button className="ds-btn ds-btn--primary ds-btn--sm" disabled={busy || !emailInfo.mailEnabled || !emailForm.email.trim() || (hasPassword && !emailForm.current)}>{emailInfo.email ? '이메일 변경' : '이메일 등록'}</button>
        </form>
        {!emailInfo.mailEnabled && <p className="account-hint">지금은 메일 서버가 준비되지 않아 이메일을 등록할 수 없어요.</p>}
      </div>}
    </Row>
    <Row icon="link" label="간편 로그인" value="소셜 계정 연결" action={<button {...toggle('social')}>{open === 'social' ? '닫기' : '관리'}</button>}>
      {open === 'social' && <div id="settings-social" className="mypage-row-panel"><SocialLogin user={user} /></div>}
    </Row>
    {message && <li className="mypage-row-message" role="alert">{message}</li>}
  </MyPageSection>;
}
