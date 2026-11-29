import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { account, onAccountChange } from '../sync';
import { visitorId } from '../track';
import { useMembership, TIER_NAMES } from '../membership';
import { factForDay, koreanDay, QUIZ_SIZE } from '../data/todayCs';
import { QUOTES, quoteForDay } from '../data/quotes';
import { loadNewsletterEnabled } from '../newsletterStatus';
import TierBadge from '../components/TierBadge';
import LineIcon from '../components/LineIcon';
import HomeRank from '../components/HomeRank';
import HomeReview from '../components/HomeReview';
import HomeFieldArt from '../components/HomeFieldArt';
import { OPEN_SUBSCRIBE_EVENT } from '../components/HeaderSubscribe';
import './Main.css';

// 바로가기 카드 아이콘(직접 그린 플랫 일러스트 SVG). 파일 이름이 카드의 icon 값이다
const HOME_ICONS = import.meta.glob('../assets/home-icons/*.svg', { eager: true, query: '?url', import: 'default' });

// 나의쿠키 메인(2.0). 위에서부터 오늘의 한 줄 → 사이트 소개와 실시간 순위 → 오늘의 CS → 소식 띠 →
// 분야별로 골라 풀기 → 더 많은 연습 순서로 읽힌다. 학습 메일 구독은 상단 오른쪽 [구독] 버튼이 맡는다.
// 학습 기록 요약은 무거운 문제은행 데이터를 쓰므로 화면이 뜬 뒤에 불러온다(첫 화면을 가볍게)

// 분야 카드. tone은 카드 바탕과 그림의 대표 색, art는 HomeFieldArt의 장면 이름
const FIELDS = [
  { to: '/web', art: 'web', tone: '#4f7cf0', name: '웹 개발', sub: '웹노트로 개념을 읽고, 개념 문제와 실무형 문제로 확인해요', tags: ['HTTP', 'Spring', 'JPA', '실무형 50문제'], wide: true },
  { to: '/exam', art: 'exam', tone: '#7a6cf0', name: '전공필기', sub: '운영체제, 네트워크, DB 기업별 기출' },
  { to: '/interview', art: 'interview', tone: '#e0662f', name: '면접 연습', sub: '카메라를 켜고 실전처럼 답해요' },
  { to: '/ai', art: 'ai', tone: '#d0458a', name: 'AI', sub: '딥러닝, 머신러닝, 빅데이터' },
  { to: '/aptitude', art: 'aptitude', tone: '#c9961a', name: 'NCS와 인적성', sub: '언어, 수리, 추리' },
  { to: '/certifications', art: 'cert', tone: '#2f9a63', name: '자격증', sub: '추천 자격증과 시험 달력' },
  { to: '/news', art: 'news', tone: '#2a8fb8', name: '기업 소식', sub: '기술블로그와 뉴스룸 새 글' },
];
// 분야 카드에 다 담지 못한 연습 바로가기
const MORE_PRACTICE = [
  { to: '/quests', icon: 'quest', name: '오늘의 퀘스트', sub: '하루 5, 15, 30문제 풀고 포인트 받기' },
  { to: '/duel', icon: 'duel', name: '친구와 CS 대결', sub: '같은 10문제로 1:1 실시간 대결' },
  { to: '/notes', icon: 'notes', name: '전공노트', sub: '운영체제, 네트워크, DB 개념 정리' },
  { to: '/topics', icon: 'topics', name: '주제별 통합 문제집', sub: '과목별로 모아 풀기' },
  { to: '/calc', icon: 'calc', name: '계산 문제 무한 연습', sub: '서브넷, 페이지, 진법' },
  { to: '/bug-hunt', icon: 'bug', name: '버그 찾기', sub: '코드 읽고 원인 찾기' },
];
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
// "오늘의 CS부터": 주소의 #만으로는 화면이 내려가지 않아 직접 그 카드로 내린다(상단 머리말 높이는 scroll-margin으로 비운다)
const scrollToToday = event => {
  const card = document.getElementById('mn-today');
  if (!card) return;
  event.preventDefault();
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
const tokenSnapshot = () => account()?.token || '';

// 오늘의 CS 5문제 중 몇 개를 풀었는지(오늘의 CS가 쓰는 저장 위치를 읽기만 한다)
function readTodayDone(day) {
  const identity = account() ? `account:${account().id || account().token}` : `visitor:${visitorId()}`;
  try {
    const saved = JSON.parse(localStorage.getItem(`today-cs:v1:${day}:${identity}`));
    return saved && typeof saved === 'object' ? Math.min(QUIZ_SIZE, Object.keys(saved).length) : 0;
  } catch { return 0; }
}

export default function Main() {
  useSyncExternalStore(onAccountChange, tokenSnapshot, () => '');
  const user = account();
  const { membership } = useMembership();
  const [learning, setLearning] = useState(null);
  const [mailOn, setMailOn] = useState(false);
  const day = koreanDay();
  const today = factForDay(day);
  const [todayDone] = useState(() => readTodayDone(day));
  const now = new Date();
  const dateLabel = `${now.getMonth() + 1}월 ${now.getDate()}일 ${WEEKDAYS[now.getDay()]}요일`;

  useEffect(() => {
    let alive = true;
    import('../learningStats')
      .then(m => { if (alive) setLearning(m.collectLearning(account())); })
      .catch(() => {});
    loadNewsletterEnabled().then(value => { if (alive) setMailOn(value); });
    return () => { alive = false; };
  }, []);

  const goalDone = todayDone >= QUIZ_SIZE;

  return (
    <div className="mn">
      <QuoteLine />

      {/* 히어로: 왼쪽 소개(로그인하면 인사), 오른쪽 실시간 순위 */}
      <section className="mn-hero ds-rise" aria-labelledby="mn-hero-title">
        <div className="mn-intro">
          <p className="mn-eyebrow">{user?.nickname ? dateLabel : '개발자 취업 준비, 나의쿠키'}</p>
          <h1 id="mn-hero-title" className="mn-h1">
            {user?.nickname ? <>{user.nickname}님,<br />오늘은 뭘 공부해 볼까요?</> : <>매일 한 문제씩,<br />합격까지 쌓아 가요</>}
          </h1>
          <p className="mn-sub">전공필기부터 웹 개발, AI, 인적성, 면접까지 한곳에서 풀어요. 푼 만큼 순위가 오르고, 틀린 문제는 오답노트에 모여요.</p>
          {(membership || learning?.streak > 0) && <div className="mn-chips">
            {membership && <Link to="/account" className="ds-chip"><TierBadge tier={membership.tier} division={membership.division} />{TIER_NAMES[membership.tier]}</Link>}
            {learning?.streak > 0 && <Link to="/stats" className="ds-chip">{learning.streak}일 연속 학습</Link>}
            {membership?.nextTier && <span className="ds-chip ds-chip--soft">승급까지 {membership.remaining.toLocaleString()}문제</span>}
          </div>}
          <div className="mn-cta">
            <Link to="/cs" className="ds-btn ds-btn--primary mn-start">공부 시작하기</Link>
            <a href="#mn-today" className="mn-textlink" onClick={scrollToToday}>오늘의 CS부터 <LineIcon name="chevron" size={15} /></a>
          </div>
        </div>
        <HomeRank />
      </section>

      {/* 오늘의 CS: 날마다 바뀌는 개념 하나와 5문제 */}
      <Link to="/cs" id="mn-today" className="mn-today">
        <span className="mn-today-text">
          <span className="mn-today-meta"><em>오늘의 CS</em>{dateLabel}, 한국 시간 00시에 바뀌어요</span>
          <b>{today.t}</b>
          <small>{today.s}</small>
        </span>
        <span className="mn-today-side">
          <span className="mn-dots" role="img" aria-label={`${QUIZ_SIZE}문제 중 ${todayDone}문제 풀었어요`}>
            {Array.from({ length: QUIZ_SIZE }, (_, i) => <i key={i} className={i < todayDone ? 'on' : ''} />)}
          </span>
          <span className="mn-today-go">{goalDone ? '오늘 5문제 완료' : todayDone ? `이어 풀기 ${todayDone}/${QUIZ_SIZE}` : `${QUIZ_SIZE}문제 풀기`} <LineIcon name="chevron" size={15} /></span>
        </span>
      </Link>

      {/* 소식 띠: 새 문제집과 학습 메일(메일은 상단 [구독] 창을 연다) */}
      <div className={`mn-promos${mailOn ? '' : ' one'}`}>
        <Link to="/web/practical" className="mn-promo" style={{ '--tone': '#e0662f' }}>
          <code>SELECT ... FOR UPDATE</code>
          <span><b>실무형 문제 50개</b><small>실제 코드를 읽고 무엇이 문제인지 찾아요</small></span>
          <LineIcon name="chevron" size={18} className="mn-chev" />
        </Link>
        {mailOn && <button type="button" className="mn-promo" style={{ '--tone': '#2f9a63' }} onClick={() => window.dispatchEvent(new Event(OPEN_SUBSCRIBE_EVENT))}>
          <code>08:30</code>
          <span><b>평일 아침, 학습 메일 한 통</b><small>실무형 문제와 이어지는 기술블로그, 해설까지</small></span>
          <LineIcon name="chevron" size={18} className="mn-chev" />
        </button>}
      </div>

      {/* 학습 메일 연습에서 틀린 문제가 있으면 하루 3개 복습(없으면 안 보인다) */}
      <HomeReview />

      <Section id="mn-fields" title="분야별로 골라 풀기">
        <div className="mn-fields">
          {FIELDS.map(f => <Link key={f.to} to={f.to} className={`mn-field${f.wide ? ' wide' : ''}`} style={{ '--tone': f.tone }}>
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

      <Section id="mn-more" title="더 많은 연습">
        <div className="mn-cards">{MORE_PRACTICE.map(item => <Category key={item.to} {...item} />)}</div>
      </Section>
    </div>
  );
}

// 오늘의 한 줄: 맨 위 가운데 작은 한 줄. 옆 버튼으로 다른 문장을 본다
function QuoteLine() {
  const [quote, setQuote] = useState(quoteForDay);
  const next = () => setQuote(q => QUOTES[(Math.max(0, QUOTES.indexOf(q)) + 1) % QUOTES.length]);
  return <figure className="mn-quote">
    <blockquote>{quote.text}</blockquote>
    {quote.by && <figcaption>{quote.by}</figcaption>}
    <button type="button" className="mn-quote-next" onClick={next} aria-label="다른 문장 보기" title="다른 문장 보기">
      <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 8A6 6 0 0 0 4.6 7M4.5 12a6 6 0 0 0 10.9 1M15.5 3.5V8H11M4.5 16.5V12H9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  </figure>;
}

function Section({ id, title, more, children }) {
  return <section className="mn-section" aria-labelledby={id}>
    <div className="mn-section-head">
      <h2 id={id}>{title}</h2>
      {more && <Link to={more.to} className="mn-section-more">{more.label} <LineIcon name="chevron" size={14} /></Link>}
    </div>
    {children}
  </section>;
}

function Category({ to, icon, name, sub }) {
  return <Link to={to} className="ds-card mn-cat">
    <img className="mn-cat-icon" src={HOME_ICONS[`../assets/home-icons/${icon}.svg`]} alt="" width="44" height="44" />
    <span className="mn-cat-text"><b>{name}</b><small>{sub}</small></span>
    <LineIcon name="chevron" size={18} className="mn-chev" />
  </Link>;
}
