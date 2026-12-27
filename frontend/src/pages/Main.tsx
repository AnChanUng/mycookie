import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { account, onAccountChange } from '../sync';
import { useRecordsVersion } from '../hooks/useExamProgress';
import { quoteForDay } from '../data/quotes';
import LineIcon from '../components/LineIcon';
import HeroShowcase from '../components/HeroShowcase';
import { hasOpenWrong } from '../bankRecords';
import { continueTarget } from '../continueTarget';
import HomeFieldArt from '../components/HomeFieldArt';
import HomeReads, { HomeTicker } from '../components/HomeReads';
import HomeReels from '../components/HomeReels';
import { TREE_NOTICE_END, treeOnHome } from '../data/cookieTree';
import './Main.css';

// 마이쿠키 메인(2.0). 위에서부터 오늘의 한 줄 → 사이트 소개와 실시간 순위 → 흐르는 소식 →
// 분야별로 골라 풀기 → 이번 주 읽을거리 순서로 읽힌다. 학습 메일 구독은 상단 오른쪽 [구독] 버튼이 맡고,
// 예전의 "더 많은 연습" 바로가기는 전공필기 화면(/exam)으로 옮겼다.
// 학습 기록 요약은 무거운 문제은행 데이터를 쓰므로 화면이 뜬 뒤에 불러온다(첫 화면을 가볍게)

// 분야 카드. tone은 카드 바탕과 그림의 대표 색, art는 HomeFieldArt의 장면 이름
const FIELDS = [
  { to: '/web', art: 'web', tone: 'var(--tone-web)', name: '웹 개발', sub: '웹노트로 개념을 읽고, 개념 문제와 실무형 문제로 확인해요', tags: ['HTTP', 'Spring', 'JPA', '실무형 50문제'], wide: true },
  { to: '/exam', art: 'exam', tone: 'var(--tone-exam)', name: '전공필기', sub: '운영체제, 네트워크, DB 기업별 기출' },
  { to: '/interview', art: 'interview', tone: 'var(--tone-interview)', name: '면접 연습', sub: '면접 질문과 모범답안으로 연습해요' },
  { to: '/ai', art: 'ai', tone: 'var(--tone-ai)', name: 'AI', sub: '딥러닝, 머신러닝, 빅데이터' },
  // 인적성은 사이트 안 화면 없이 바깥 모의고사(링커리어 CBT)로 바로 보낸다
  { art: 'aptitude', tone: 'var(--tone-aptitude)', name: '인적성', sub: '바깥 모의고사로 바로 이동해요', out: [
    { name: 'SKCT', href: 'https://cbt.linkareer.com/exam/detail/1231' },
    { name: '삼성 GSAT', href: 'https://cbt.linkareer.com/exam/detail/1230' },
  ] },
  { to: '/certifications', art: 'cert', tone: 'var(--tone-cert)', name: '자격증', sub: '추천 자격증과 시험 달력' },
  { to: '/tech-blogs', art: 'news', tone: 'var(--tone-news)', name: '기업 소식', sub: '기술블로그와 뉴스룸 새 글' },
];
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const tokenSnapshot = () => account()?.token || '';
// "공부 시작하기": 아래 "분야별로 골라 풀기"로 부드럽게 내려간다(머리말 높이는 scroll-margin으로 비운다)
const scrollToFields = event => {
  const section = document.getElementById('mn-fields')?.closest('section');
  if (!section) return;
  event.preventDefault();
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// 히어로 왼쪽 "바로 시작": 인사는 한 줄로 줄이고, 지금 누를 일 하나를 크게 보여 준다.
// 풀던 문제가 있으면 이어 풀기, 없으면 틀린 문제 다시 풀기, 둘 다 없으면 분야 고르기로 내려간다
const QUICK = [
  { to: '/web', name: '웹 개발', tone: 'var(--tone-web)', icon: 'code' },
  { to: '/exam', name: '전공필기', tone: 'var(--tone-exam)', icon: 'book' },
  { to: '/ai', name: 'AI', tone: 'var(--tone-ai)', icon: 'brain' },
  { to: '/interview', name: '면접', tone: 'var(--tone-interview)', icon: 'video' },
  { to: '/certifications', name: '자격증', tone: 'var(--tone-cert)', icon: 'medal' },
];

function QuickStart({ user, dateLabel, learning, resume }: { user?; dateLabel?; learning?; resume? }) {
  const wrong = learning?.wrongOpen || 0;
  const greet = user?.nickname ? `${dateLabel}, ${user.nickname}님` : '개발자 올인원 학습 플랫폼, 마이쿠키';
  return (
    <div className="mn-intro mn-qs">
      <p className="mn-eyebrow">{greet}</p>
      <h1 id="mn-hero-title" className="mn-h1 mn-qs-title">{resume ? '하던 공부부터 이어서 해요' : wrong > 0 ? '틀린 문제부터 다시 풀어요' : '오늘 한 문제, 바로 풀어 봐요'}</h1>
      {!user && <p className="mn-sub">전공필기, 웹 개발, AI, 면접까지 한곳에서 풀고 순위로 쌓아요.</p>}

      {resume ? (
        <Link to={resume.to} className="mn-qs-main">
          <span className="mn-qs-text">
            {/* 다 답했지만 채점을 누르지 않은 상태는 "채점만 남았어요"로 따로 알린다 */}
            <span className="mn-qs-kind">{resume.total && resume.done >= resume.total ? '채점만 남았어요' : resume.kind}</span>
            <b>{resume.name}</b>
          </span>
          <small>{!resume.total ? '이어서 풀기' : resume.done >= resume.total ? '채점하러 가기' : `${resume.done} / ${resume.total} 답변`}</small>
          <span className="mn-qs-go" aria-hidden="true"><LineIcon name="chevron" size={16} /></span>
          {resume.total > 0 && <span className="mn-qs-bar" aria-hidden="true"><i style={{ width: `${Math.round((Math.min(resume.done, resume.total) / resume.total) * 100)}%` }} /></span>}
        </Link>
      ) : (
        <div className="mn-cta">
          {wrong > 0
            ? <Link to="/weak" className="ds-btn ds-btn--primary mn-start">틀린 문제 {wrong}개 다시 풀기</Link>
            : <a href="#mn-fields" className="ds-btn ds-btn--primary mn-start" onClick={scrollToFields}>공부 시작하기</a>}
        </div>
      )}
      {resume && wrong > 0 && <Link to="/weak" className="mn-qs-sub">틀린 문제 {wrong}개 다시 풀기</Link>}

      <div className="mn-qs-fields">
        <span className="mn-qs-label">바로 풀기</span>
        <div className="mn-qs-chips">
          {QUICK.map(f => <Link key={f.to} to={f.to} className="mn-qs-chip" style={{ '--tone': f.tone }}><LineIcon name={f.icon} size={16} />{f.name}</Link>)}
        </div>
      </div>
    </div>
  );
}

function HomeCampaign() {
  const [visible, setVisible] = useState(() => treeOnHome(Date.now()));
  useEffect(() => {
    if (!visible) return;
    const check = () => setVisible(treeOnHome(Date.now()));
    const timer = window.setTimeout(check, Math.max(0, TREE_NOTICE_END - Date.now()));
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, [visible]);

  if (!visible) return <Link to="/backend-interview" className="mn-cookie-tree mn-backend-campaign">
    <span className="mn-backend-campaign-icon" aria-hidden="true"><LineIcon name="book" size={25} /></span>
    <span>2027년 백엔드 신입 면접, 어떤 질문이 나올까?</span>
    <b>모음집 보러가기 <LineIcon name="chevron" size={16} /></b>
  </Link>;
  return <Link to="/cookie-tree" className="mn-cookie-tree">
    <img src="/cookie/tree.webp" width="56" height="56" alt="" />
    <span><small>연말 기획전</small>신입 백엔드 면접 쿠키 트리</span>
    <b>바로가기 <LineIcon name="chevron" size={16} /></b>
  </Link>;
}

export default function Main() {
  useSyncExternalStore(onAccountChange, tokenSnapshot, () => '');
  const user = account();
  const [learning, setLearning] = useState(null);
  // 다른 기기 기록을 받아 합쳤거나 계정이 바뀌면 다시 센다
  const records = useRecordsVersion();
  const [resume] = useState(continueTarget);
  const now = new Date();
  const dateLabel = `${now.getMonth() + 1}월 ${now.getDate()}일 ${WEEKDAYS[now.getDay()]}요일`;

  useEffect(() => {
    // 여기서는 틀린 문제 수만 쓴다. 틀린 문제가 없으면 문제 데이터를 내려받지 않는다
    if (!hasOpenWrong()) { setLearning(null); return undefined; }
    let alive = true;
    import('../learningStats')
      .then(m => { if (alive) setLearning(m.collectLearning(account())); })
      .catch(() => {});
    return () => { alive = false; };
  }, [records]);

  return (
    <div className="mn">
      <HomeCampaign />
      <QuoteLine />

      {/* 히어로: 왼쪽 소개(로그인하면 인사), 오른쪽 실시간 순위 */}
      <section className="mn-hero ds-rise" aria-labelledby="mn-hero-title">
        <QuickStart user={user} dateLabel={dateLabel} learning={learning} resume={resume} />
        {/* 실시간 순위와 휴대폰 알림 화면을 10초마다 번갈아 보여 준다 */}
        <HeroShowcase />
      </section>

      {/* 흐르는 소식: 새 기술블로그 글과 최근 패치노트 */}
      <HomeTicker />

      <Section id="mn-fields" title="분야별로 골라 풀기">
        <div className="mn-fields">
          {FIELDS.map(f => f.out ? <div key={f.name} className="mn-field mn-field--out" style={{ '--tone': f.tone }}>
            <span className="mn-field-art"><HomeFieldArt name={f.art} /></span>
            <span className="mn-field-text">
              <b>{f.name}</b>
              <small>{f.sub}</small>
              <span className="mn-field-outs">{f.out.map(o => <a key={o.name} href={o.href} target="_blank" rel="noopener noreferrer">{o.name}<span aria-hidden="true">↗</span><span className="sr-only">(새 탭에서 열림)</span></a>)}</span>
            </span>
          </div> : <Link key={f.to} to={f.to} className={`mn-field${f.wide ? ' wide' : ''}`} style={{ '--tone': f.tone }}>
            <span className="mn-field-art"><HomeFieldArt name={f.art} /></span>
            <span className="mn-field-text">
              <b>{f.name}</b>
              <small>{f.sub}</small>
              {f.tags && <span className="mn-tags">{f.tags.map(t => <i key={t}>{t}</i>)}</span>}
            </span>
            <span className="mn-field-go" aria-hidden="true"><LineIcon name="chevron" size={16} /></span>
          </Link>)}
        </div>
      </Section>

      <HomeReads />

      {/* 인스타그램 6시 면접 퀴즈 릴스가 오른쪽으로 흐르는 띠 */}
      <HomeReels />
    </div>
  );
}

// 오늘의 한 줄: 맨 위 가운데 작은 한 줄. 하루에 한 문장으로 고정한다
function QuoteLine() {
  const [quote] = useState(quoteForDay);
  return <figure className="mn-quote">
    <blockquote>{quote.text}</blockquote>
    {quote.by && <figcaption>{quote.by}</figcaption>}
  </figure>;
}

function Section({ id, title, more, children }: { id?; title?; more?; children? }) {
  return <section className="mn-section" aria-labelledby={id}>
    <div className="mn-section-head">
      <h2 id={id}>{title}</h2>
      {more && <Link to={more.to} className="mn-section-more">{more.label} <LineIcon name="chevron" size={14} /></Link>}
    </div>
    {children}
  </section>;
}

