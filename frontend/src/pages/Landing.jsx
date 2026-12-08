import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { account } from '../sync';
import './Landing.css';

// 서비스 소개. 첫 화면은 계속 움직이는 영상처럼 기능 화면이 흐르고,
// 아래로 내리면 구역마다 한 문장과 큰 화면이 하나씩 떠오른다.
// 움직임 줄이기 설정이면 처음부터 멈춘 화면을 보여 준다.

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// 화면에 들어온 요소에 is-visible을 붙이고, 구역마다 스크롤 진행도(--p, 0~1)를 적어 화면이 커지며 다가오게 한다
function useScenes() {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const items = root.querySelectorAll('[data-reveal]');
    const scenes = [...root.querySelectorAll('[data-scene]')];
    if (!('IntersectionObserver' in window) || reduceMotion()) {
      items.forEach(el => el.classList.add('is-visible'));
      scenes.forEach(el => el.style.setProperty('--p', '1'));
      return undefined;
    }
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        e.target.classList.toggle('is-visible', e.isIntersecting);
      }
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
    items.forEach(el => io.observe(el));

    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      for (const el of scenes) {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) continue;
        // 구역 윗변이 화면 아래에서 화면 40% 높이까지 올라오는 동안 0에서 1로
        const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.6)));
        el.style.setProperty('--p', p.toFixed(3));
      }
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}

// 화면에 들어오면 0부터 목표 숫자까지 올라간다
function CountUp({ to }) {
  const ref = useRef(null);
  const [still] = useState(() => typeof window === 'undefined' || !('IntersectionObserver' in window) || reduceMotion());
  const [value, setValue] = useState(still ? to : 0);
  useEffect(() => {
    const el = ref.current;
    if (!el || still) return undefined;
    let frame;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / 1400);
        setValue(Math.round(to * (1 - Math.pow(1 - t, 3))));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(frame); };
  }, [to, still]);
  return <span ref={ref}>{value.toLocaleString('ko-KR')}</span>;
}

// 첫 화면 뒤로 흐르는 기능 화면 조각들(영상의 장면처럼 세 줄이 서로 다른 속도로 흐른다)
const REEL = [
  [['전공필기', '교착상태가 일어나는 네 가지 조건이 아닌 것은?'], ['웹 개발', '@Transactional 안에서 메일을 보내면?'], ['인적성', '수열의 다음 수를 고르세요'], ['기술면접', 'TCP와 UDP는 무엇이 다른가요?']],
  [['AI', '과적합을 줄이는 방법이 아닌 것은?'], ['기술블로그', '결제 API에서 중복 요청 막기'], ['쿠키 도우미', '③번은 왜 틀렸어요?'], ['실시간 대결', '같은 10문제로 1:1 대결']],
  [['오답노트', '틀린 문제만 모아 다시 풀기'], ['웹노트', 'JPA 변경 감지는 언제 일어날까요?'], ['전공노트', '프로세스와 스레드의 메모리 차이'], ['내 학습', '연속 학습 12일째']],
];

function HeroReel() {
  return (
    <div className="lp-reel" aria-hidden="true">
      {REEL.map((col, i) => (
        <div key={i} className={`lp-reel-col c${i}`}>
          {[...col, ...col].map(([tag, text], j) => (
            <div key={j} className="lp-reel-card">
              <small>{tag}</small>
              <b>{text}</b>
              <span className="lp-reel-line" /><span className="lp-reel-line short" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// 구역마다 보여 줄 큰 화면. 화면에 들어오면 안의 장면이 반복 재생된다
function Screen({ kind }) {
  if (kind === 'exam') return (
    <div className="ls ls-exam">
      <span className="ls-chip">금융공기업 IT, 1회</span>
      <strong>교착상태가 일어나는 네 가지 조건이 아닌 것은?</strong>
      {['상호 배제', '점유와 대기', '선점 가능', '순환 대기'].map((o, i) => (
        <span key={o} className={`ls-opt o${i}`}><i>{i + 1}</i>{o}</span>
      ))}
      <span className="ls-result">정답이에요. 비선점이어야 교착상태가 생겨요</span>
    </div>
  );
  if (kind === 'web') return (
    <div className="ls ls-code">
      <pre>
        <span className="l1">@Transactional</span>
        <span className="l2">public void order(Long id) {'{'}</span>
        <span className="l3">  stock.decrease(id);</span>
        <span className="l4 bug">  mail.send(user);</span>
        <span className="l5">{'}'}</span>
      </pre>
      <span className="ls-note">롤백되어도 메일은 이미 나가요. 커밋 뒤에 보내도록 고쳐 볼까요?</span>
    </div>
  );
  if (kind === 'ai') return (
    <div className="ls ls-ai">
      <div className="ls-ai-chart">
        <small>학습 손실과 검증 손실</small>
        <svg viewBox="0 0 300 120" preserveAspectRatio="none">
          <path className="train" d="M0 10 C60 60, 120 90, 300 108" />
          <path className="valid" d="M0 18 C60 62, 110 78, 160 74 S250 50, 300 36" />
        </svg>
      </div>
      <strong>검증 손실이 다시 오르기 시작했어요. 무엇을 의심해야 할까요?</strong>
      <span className="ls-chip ok">과적합</span>
    </div>
  );
  if (kind === 'aptitude') return (
    <div className="ls ls-apt">
      <div className="ls-timer"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" /><circle className="run" cx="22" cy="22" r="19" /></svg><b>0:42</b></div>
      <div>
        <small>수리, 수열</small>
        <strong>2, 6, 12, 20, 30, ( ? )</strong>
        <div className="ls-apt-picks">{[36, 40, 42, 48].map(n => <span key={n} className={n === 42 ? 'right' : ''}>{n}</span>)}</div>
      </div>
    </div>
  );
  if (kind === 'interview') return (
    <div className="ls ls-iv">
      <span className="ls-chip">운영체제</span>
      <strong>프로세스와 스레드는 메모리 측면에서 무엇이 다른가요?</strong>
      <div className="ls-wave">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 6) * 0.12}s` }} />)}</div>
      <span className="ls-rec"><b /> 내 답변 녹음 중 0:12</span>
      <span className="ls-answer">스레드는 같은 프로세스의 코드, 데이터, 힙을 함께 쓰고 스택만 따로 가져요.</span>
    </div>
  );
  if (kind === 'blog') return (
    <div className="ls ls-blog">
      <small className="ls-blog-head">따끈한 새 글</small>
      <div className="ls-blog-feed">
        {[...Array(2)].flatMap((_, k) => [
          ['결제 API에서 중복 요청 막기', '멱등성 키 설계'],
          ['대규모 트래픽에서 캐시 다루기', '캐시 스탬피드 대응'],
          ['쿠버네티스로 무중단 배포하기', '롤링 업데이트 실전'],
          ['검색 서비스 응답을 절반으로', '색인 구조 개선기'],
          ['MSA에서 트랜잭션 나누기', '사가 패턴 적용기'],
        ].map(([t, s]) => <div key={`${k}${t}`} className="ls-blog-row"><span className="ls-thumb" /><span><b>{t}</b><small>{s}</small></span></div>))}
      </div>
    </div>
  );
  // 쿠키 도우미
  return (
    <div className="ls ls-chat">
      <p className="q">③번은 왜 틀렸어요?</p>
      <p className="a">③은 선점 가능이라서 틀렸어요. 교착상태는 자원을 빼앗을 수 없는 비선점일 때 생겨요.</p>
      <p className="q q2">그럼 교착상태는 어떻게 막아요?</p>
      <p className="a a2">네 조건 중 하나만 깨면 돼요. 예를 들어 자원에 순서를 매겨 순환 대기를 없애요.</p>
    </div>
  );
}

const SCENES = [
  { key: 'exam', eyebrow: '전공필기', title: ['기업별 기출 흐름 그대로', '실전처럼 풀어요'], body: '금융공기업, 공기업, 컴퓨터일반 필기를 기업별 문제집으로 풀고 바로 채점해요.', to: '/exam', cta: '전공필기 풀기', url: 'mycookie / 전공필기' },
  { key: 'web', eyebrow: '웹 개발', title: ['코드를 읽고', '무엇이 문제인지 찾아요'], body: 'HTTP, Spring, JPA 개념을 읽고, 실무형 문제로 실제 코드의 빈틈을 찾아 고쳐요.', to: '/web', cta: '웹 개발 공부하기', url: 'mycookie / 웹 개발', dark: true },
  { key: 'ai', eyebrow: 'AI', title: ['AI도 기초부터', '문제로 다져요'], body: '머신러닝, 딥러닝 기초를 문제로 풀면서 그래프와 개념이 무엇을 말하는지 익혀요.', to: '/ai', cta: 'AI 문제 풀기', url: 'mycookie / AI' },
  { key: 'aptitude', eyebrow: '인적성', title: ['시간 안에 푸는 감각,', '인적성도 미리'], body: '수리, 추리 유형을 제한 시간 안에 풀어 보며 실전 속도를 몸에 익혀요.', to: '/aptitude', cta: '인적성 연습하기', url: 'mycookie / 인적성', dark: true },
  { key: 'interview', eyebrow: '기술면접', title: ['먼저 말해 보고', '답을 펼쳐 보세요'], body: '주제별 면접 질문에 내 목소리로 답해 보고, 정리된 답으로 빈틈을 채워요.', to: '/interview', cta: '면접 연습하기', url: 'mycookie / 기술면접' },
  { key: 'blog', eyebrow: '기술블로그', title: ['매일 아침,', '기업 기술블로그 새 글'], body: '국내 IT 기업 기술블로그의 새 글을 한곳에 모아 두어요. 읽은 글은 표시돼요.', to: '/tech-blogs', cta: '새 글 보기', url: 'mycookie / 기술블로그', dark: true },
  { key: 'chat', eyebrow: '쿠키 도우미', title: ['막히는 문제는', '바로 물어보세요'], body: '풀던 문제에서 쿠키 도우미를 열면, 왜 틀렸는지 그 자리에서 설명해 드려요.', to: '/exam', cta: '문제 풀면서 물어보기', url: 'mycookie / 쿠키 도우미' },
];

const MORE = [
  ['실시간 대결', '같은 10문제로 1:1, 단체전', '/duel'],
  ['오답노트', '틀린 문제만 모아 다시', '/weak'],
  ['통합 검색', '문제, 노트, 블로그를 한 번에', '/search'],
  ['내 학습', '연속 학습, 약한 주제, 티어', '/account#records'],
];

export default function Landing() {
  const ref = useScenes();
  const [paused, setPaused] = useState(reduceMotion);
  const signedIn = !!account()?.token;
  const start = signedIn ? '/account#records' : '/';
  return (
    <div className={`lp${paused ? ' is-paused' : ''}`} ref={ref}>
      <section className="lp-hero">
        <HeroReel />
        <div className="lp-hero-shade" aria-hidden="true" />
        <div className="lp-hero-inner">
          <p className="lp-hero-brand lp-rise">나의쿠키</p>
          <h1 className="lp-rise">개발자 취업 준비,<br />여기서 끝까지</h1>
          <p className="lp-hero-sub lp-rise">전공필기부터 기술면접까지, 풀고 기록하고 다시 보는 곳</p>
          <div className="lp-cta lp-rise">
            <Link to={start} className="lp-btn white">{signedIn ? '내 학습 이어가기' : '무료로 시작하기'}</Link>
            <a href="#lp-scenes" className="lp-btn line">둘러보기</a>
          </div>
        </div>
        <button type="button" className="lp-play" onClick={() => setPaused(v => !v)} aria-pressed={paused} aria-label={paused ? '움직이는 화면 재생' : '움직이는 화면 멈춤'}>
          {paused
            ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>}
        </button>
      </section>

      <section className="lp-statement">
        <h2 data-reveal>무엇부터 할지 고민하는 시간보다<br /><em>한 문제 더 푸는 시간</em>이 많아지도록</h2>
        <p data-reveal>전공, 웹 개발, AI, 인적성, 면접까지 취업 준비에 필요한 것을 한곳에 모았어요.</p>
      </section>

      <div id="lp-scenes">
        {SCENES.map(s => (
          <section key={s.key} className={`lp-scene${s.dark ? ' dark' : ''}`} data-scene>
            <div className="lp-scene-text" data-reveal>
              <p className="lp-eyebrow">{s.eyebrow}</p>
              <h2>{s.title[0]}<br />{s.title[1]}</h2>
              <p>{s.body}</p>
              <Link to={s.to} className="lp-link">{s.cta} <span aria-hidden="true">→</span></Link>
            </div>
            <div className="lp-device" data-reveal aria-hidden="true">
              <div className="lp-device-bar"><i /><i /><i /><span>{s.url}</span></div>
              <div className="lp-device-body"><Screen kind={s.key} /></div>
            </div>
          </section>
        ))}
      </div>

      <section className="lp-more">
        <h2 data-reveal>그리고, 매일 쓰게 되는 것들</h2>
        <div className="lp-more-grid">
          {MORE.map(([t, d, to]) => (
            <Link key={t} to={to} className="lp-tile" data-reveal>
              <b>{t}</b><span>{d}</span><i aria-hidden="true">→</i>
            </Link>
          ))}
        </div>
      </section>

      <section className="lp-numbers">
        <h2 data-reveal>지금 바로 풀 수 있어요</h2>
        <div className="lp-number-grid">
          {[[2305, '문제', '기업별 기출, 예상 문제'], [169, '개', '전공노트 문답'], [57, '개', '웹노트 문답'], [19, '곳', '기업 기술블로그']].map(([n, unit, label]) => (
            <div key={label} className="lp-number" data-reveal>
              <b><CountUp to={n} /><small>{unit}</small></b>
              <p>{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-final">
        <div data-reveal>
          <h2>오늘의 한 문제부터<br />시작해 볼까요?</h2>
          <Link to={start} className="lp-btn white">{signedIn ? '내 학습 이어가기' : '무료로 시작하기'}</Link>
          <p className="lp-all"><Link to="/all">모든 학습 메뉴 보기 →</Link></p>
        </div>
      </section>
    </div>
  );
}
