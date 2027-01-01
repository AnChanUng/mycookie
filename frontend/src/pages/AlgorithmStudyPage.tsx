import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, KeyboardEvent, MouseEvent, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api from '../api';
import { membershipHeaders } from '../membership';
import SplashReady from '../components/SplashReady';
import { applySeo, writeHead } from '../seo';
import { CodeTokens } from '../components/Code';
import { tokenLines } from '../codeTokens';
import { LANGUAGES, attendsProblem, attendsWeek, cleanTitle, defaultStudyWeek, fromCode, groupByWeek, peopleOf, platformOf, problemWeeks, percentSolved, semesterOf, studySemesterProgress, safeUrl, shortName, solvedCount, startLanguage, studyLink, studyMarkdown, dropCode, keepSharedCode, sharedCode, storeCode, storedCode } from '../algorithmStudy';
import type { Study, StudyCode, StudyDetail, StudyEdit, StudyProblem, StudySemester, StudyReview, StudySolution } from '../algorithmStudy';
import { visibleStudyCodes } from '../algorithmStudy';
import './AlgorithmStudyPage.css';

// 알고리즘 스터디 풀이. 목록은 주차별로 누가 풀었는지, 문제를 누르면 사람별 코드를 나란히 본다.
// 고른 문제, 주차, 사람은 짧은 코드로 주소 쿼리에 둬서, 이름은 드러나지 않으면서 링크로 나눌 수 있다
const POLL_MS = 5000;
const NAME_KEY = 'study-name';
const problemUrl = (id: string) => `/algorithm/problems/${encodeURIComponent(id)}`;
const problemPath = (problem: StudyProblem, values: { week?: string; who?: string }) => studyLink({ ...values, problem: problem.id, semester: semesterOf(problem) });

// 편집 코드를 실어 보낸다. 기억한 코드가 맞지 않으면 지우고, 링크로 받아 둔 코드가 있으면 그것으로 한 번 더 보낸다
async function withCode<T>(code: string, request: (headers: Record<string, string>) => Promise<T>): Promise<T> {
  try {
    const result = await request(code ? { 'X-Study-Code': code } : {});
    if (code) storeCode(code);
    return result;
  } catch (failure) {
    if (failure?.response?.data?.code !== 'ALGORITHM_EDIT_CODE_WRONG') throw failure;
    dropCode(code);
    const next = storedCode();
    if (!next || next === code) throw failure;
    return withCode(next, request);
  }
}

const fromList = (value: string | null, list: string[]) => (value && list.includes(value) ? value : '');
type Listener = (version: number) => Promise<void>;
interface Live { listen: (listener: Listener) => () => void; refresh: () => void }

// 사람마다 한 색. 목록, 사람별 화면, 코드 화면에서 같은 사람은 같은 색으로 보인다
const NO_LINES = new Set<number>();
const COLORS = 6;
const colorOf = (members: string[], name: string) => `as-c${Math.max(0, members.indexOf(name)) % COLORS}`;

// 마이쿠키의 머리말과 메뉴 없이 여는 화면이라, 머리말이 하던 제목과 검색 막기를 여기서 한다
export default function AlgorithmStudyPage() {
  const { pathname } = useLocation();
  useLayoutEffect(() => { applySeo(pathname); writeHead({ title: '알고리즘 스터디', index: false }); }, [pathname]);
  return <div className="as-site"><main className="as-wrap"><StudyApp /><SplashReady /></main></div>;
}

function StudyApp() {
  const [study, setStudy] = useState<Study | null>(null);
  const [reviewCounts, setReviewCounts] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const listener = useRef<Listener | null>(null);
  const poll = useRef<() => void>(() => {});
  const [live] = useState<Live>(() => ({
    listen: next => { listener.current = next; return () => { if (listener.current === next) listener.current = null; }; },
    refresh: () => poll.current(),
  }));
  const [params] = useSearchParams(), code = params.get('p');
  const navigate = useNavigate(), { pathname, search, hash } = useLocation();

  // 스터디원에게 준 링크(주소 뒤 #코드)로 들어오면 코드를 받아 두고, 주소창에서는 바로 지운다
  useEffect(() => {
    const shared = sharedCode(hash);
    if (!shared) return;
    keepSharedCode(shared);
    navigate(pathname + search, { replace: true });
  }, [hash, navigate, pathname, search]);

  // 처음에는 전체를 받고, 그 뒤로는 번호만 물어 바뀌었을 때만 다시 받는다. 열어 둔 문제도 같은 번호로 새로 받는다
  useEffect(() => {
    const stop = new AbortController(), { signal } = stop;
    let version: number | null = null, busy = false;
    const load = async () => {
      const { data } = await api.get<Study>('/algorithm', { signal });
      version = data.version;
      setStudy(data);
      api.get<Record<string, number>>('/algorithm/reviews', { signal }).then(r => setReviewCounts(r.data)).catch(() => {});
    };
    const check = async () => {
      if (busy || version === null || document.hidden) return;
      busy = true;
      try {
        const { data } = await api.get<{ version: number }>('/algorithm/version', { signal });
        if (data.version !== version) await load();
        await listener.current?.(data.version);
      } catch { /* 다음 번에 다시 묻는다 */ } finally { busy = false; }
    };
    load().catch(error => { if (!signal.aborted) setFailed(error?.response?.status || -1); });
    poll.current = check;
    const timer = setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    return () => { stop.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [attempt]);

  if (failed) return <Failed status={failed} retry={() => { setFailed(0); setAttempt(n => n + 1); }} />;
  if (!study) return <Loading />;
  if (!search) {
    const week = defaultStudyWeek(study.problems);
    if (week) return <Navigate replace to={studyLink({ week, semester: semesterOf({ weeks: [week] }) })} />;
  }
  const semesterParam = params.get('s');
  const linkedWeek = fromCode(params.get('w'), groupByWeek(study.problems).map(group => group.week));
  const linkedSemester = linkedWeek ? semesterOf({ weeks: [linkedWeek] }) : null;
  const semester: StudySemester = semesterParam === '1' ? 1 : semesterParam === '2' ? 2
    : linkedSemester ?? (study.problems.some(problem => semesterOf(problem) === 2) ? 2 : 1);
  const scopedStudy = { ...study, problems: study.problems.filter(problem => semesterOf(problem) === semester) };
  if (!code) return params.get('v') ? <PeopleList study={scopedStudy} semester={semester} />
    : <ProblemList key={semester} study={scopedStudy} reviews={reviewCounts} semester={semester} />;
  const problem = study.problems.find(p => p.id === fromCode(code, study.problems.map(x => x.id)));
  if (!problem) return <div className="empty"><p>이 문제를 찾지 못했어요.</p><Link className="as-btn" to={studyLink({})}>목록으로</Link></div>;
  return <ProblemView key={problem.id} study={{ ...study, problems: study.problems.filter(item => semesterOf(item) === semesterOf(problem)) }} problem={problem} live={live} />;
}

const Loading = () => <div className="loading"><div className="loading-spinner" />불러오는 중...</div>;
function Failed({ status, retry }: { status: number; retry: () => void }) {
  return <div className="empty"><p>{status === 503 ? '아직 준비 중이에요.' : '풀이를 불러오지 못했어요.'}</p><button type="button" className="as-btn" onClick={retry}>다시 불러오기</button></div>;
}

function StudyTop({ people, semester }: { people: boolean; semester: StudySemester }) {
  return <header className="as-top"><h1>알고리즘 스터디</h1><span>SSAFY 16기</span><nav className="as-seg" aria-label="스터디">
    <Link to={studyLink({ semester })} className={people ? '' : 'on'} aria-current={people ? undefined : 'page'}>문제</Link>
    <Link to={studyLink({ people: true, semester })} className={people ? 'on' : ''} aria-current={people ? 'page' : undefined}>사람별</Link>
  </nav><nav className="as-seg as-semesters" aria-label="학기">
    {([1, 2] as const).map(term => <Link key={term} to={studyLink({ semester: term, people })} className={term === semester ? 'on' : ''} aria-current={term === semester ? 'page' : undefined}>{term}학기</Link>)}
  </nav></header>;
}

function ProblemList({ study, reviews, semester }: { study: Study; reviews: Record<string, number>; semester: StudySemester }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [platform, setPlatform] = useState('');
  const [word, setWord] = useState('');
  const { members, problems } = study;
  const groups = groupByWeek(problems);
  const week = fromCode(params.get('w'), groups.map(g => g.week)), who = fromCode(params.get('m'), members);
  const visibleMembers = members.filter(name => attendsWeek(week, study.starts?.[name]));
  const change = (next: { week?: string; who?: string }) => navigate(studyLink({ week, who, semester, ...next }), { replace: true });
  // 최근 주차부터 한 번씩만. 주차가 둘인 문제는 앞선 주차 자리에 둔다
  const ordered = [...new Set(groups.flatMap(g => g.problems))];
  const platforms = [...new Set(problems.map(p => platformOf(p).name).filter(Boolean))].sort();
  const find = word.trim().toLowerCase();
  const list = ordered.filter(p => (!week || problemWeeks(p).includes(week)) && (!platform || platformOf(p).name === platform) && (!who || p.solved.includes(who))
    && (!find || `${p.title} ${cleanTitle(p)} ${platformOf(p).number}`.toLowerCase().includes(find)));

  return <div className="as-page fade-in">
    <StudyTop people={false} semester={semester} />
    <div className="as-filters">
      <select aria-label="플랫폼" value={platform} onChange={e => setPlatform(e.target.value)}><option value="">전체 플랫폼</option>{platforms.map(x => <option key={x}>{x}</option>)}</select>
      <select aria-label="주차" value={week} onChange={e => change({ week: e.target.value, who: attendsWeek(e.target.value, study.starts?.[who]) ? who : '' })}><option value="">전체 주차</option>{groups.map(g => <option key={g.week}>{g.week}</option>)}</select>
      <select aria-label="참가자별 푼 문제" value={who} onChange={e => change({ who: e.target.value })}>
        <option value="">전체 사람</option>
        {visibleMembers.map(person => {
          const count = ordered.filter(p => (!week || problemWeeks(p).includes(week))
            && attendsProblem(p, study.starts?.[person]) && p.solved.includes(person)).length;
          return <option key={person} value={person}>{person} ({count}개)</option>;
        })}
      </select>
      <input type="search" aria-label="문제 찾기" placeholder="문제 제목 / 번호 검색" value={word} onChange={e => setWord(e.target.value)} />
      <span className="as-total" role="status">{list.length} / {problems.length}문제</span>
    </div>
    <div className="as-table">
      <div className="as-row head" aria-hidden="true"><span>문제</span><span>플랫폼</span><span>주차</span><span>푼 사람</span><span>인원</span><span>리뷰</span></div>
      {list.map(p => {
        const { name, number } = platformOf(p);
        const participants = visibleMembers.filter(name => attendsProblem(p, study.starts?.[name]));
        const done = solvedCount(p, participants);
        return <div key={p.id} className="as-row">
          <Link className="as-title" to={problemPath(p, { week, who: '' })}>{cleanTitle(p) || '제목 없음'}</Link>
          <span className="as-where">{name && <code>{name} {number}</code>}</span>
          <span className="as-weeks">{problemWeeks(p).join(', ')}</span>
          <span className="as-faces" role="group" aria-label={`${p.title} 풀이`}>{participants.map(person => {
            const ok = p.solved.includes(person);
            return <Link key={person} className={ok ? `as-face ok ${colorOf(members, person)}` : 'as-face'} title={person} to={problemPath(p, { week, who: person })} aria-label={`${person}, ${ok ? '풀었음' : '아직'}`}>{shortName(person)}</Link>;
          })}</span>
          <b className="as-count">{done} / {participants.length} <small>{percentSolved(done, participants.length)}%</small></b>
          <span className="as-reviews"><span className="sr-only">리뷰 </span>{reviews[p.id] || 0}</span>
        </div>;
      })}
      {!list.length && <p className="as-none">맞는 문제가 없어요</p>}
    </div>
  </div>;
}

function PeopleList({ study, semester }: { study: Study; semester: StudySemester }) {
  const { members, problems } = study;
  const groups = groupByWeek(problems), latest = groups[0];
  const weeks = groups.filter(g => /^\d+주차$/.test(g.week)).reverse();
  const newest = [...new Set(groups.flatMap(g => g.problems))];
  return <div className="as-page fade-in">
    <StudyTop people semester={semester} />
    <div className="as-cards">{members.map(name => {
      const eligible = problems.filter(p => attendsProblem(p, study.starts?.[name]));
      const solved = newest.filter(p => eligible.includes(p) && p.solved.includes(name)), now = latest?.problems.filter(p => p.solved.includes(name)).length || 0;
      const { total, solved: count, rate } = studySemesterProgress(eligible, name);
      return <section key={name} className={`as-card ${colorOf(members, name)}`} aria-label={name}>
        <header>
          <div><h2>{name}</h2>{latest && <p className={now === latest.problems.length ? 'done' : ''}>{latest.week} {now} / {latest.problems.length}</p>}
            <span>{semester}학기 {count} / {total}문제</span></div>
          <div className="as-ring" style={{ '--rate': `${rate}%` } as CSSProperties} role="img" aria-label={`${semester}학기 ${total}문제 중 ${count}문제, ${rate}%`}><b>{count}</b><small>{rate}%</small></div>
        </header>
        <div className="as-grid" role="group" aria-label={`${name} 주차별 풀이`}>{weeks.filter(g => attendsWeek(g.week, study.starts?.[name])).map(g => {
          const label = `${g.week} ${g.problems.filter(p => p.solved.includes(name)).length} / ${g.problems.length}`;
          return <Link key={g.week} to={studyLink({ week: g.week, semester })} title={label} aria-label={label}>
            {g.problems.map(p => <i key={p.id} className={p.solved.includes(name) ? 'ok' : ''} />)}<span>{parseInt(g.week, 10)}</span>
          </Link>;
        })}</div>
        {solved.length > 0 && <ul aria-label="최근 푼 문제">{solved.slice(0, 3).map(p => <li key={p.id}><Link to={problemPath(p, { week: '', who: name })}><b>{cleanTitle(p)}</b><span>{problemWeeks(p)[0]}</span></Link></li>)}</ul>}
        <Link className="as-more" to={studyLink({ who: name, semester })}>푼 문제 모두 보기 →</Link>
      </section>;
    })}</div>
  </div>;
}

function ProblemView({ study, problem, live }: { study: Study; problem: StudyProblem; live: Live }) {
  const navigate = useNavigate();
  const [params] = useSearchParams(), { state } = useLocation();
  const [detail, setDetail] = useState<StudyDetail | null>(null);
  const [reviews, setReviews] = useState<StudyReview[]>([]);
  const [failed, setFailed] = useState(0);
  const [attempt, setAttempt] = useState(0);
  // 저장한 결과보다 먼저 떠난 응답이 늦게 와도 옛 내용으로 되돌리지 않는다
  const show = (next: StudyDetail) => setDetail(old => (old && old.version > next.version ? old : next));

  useEffect(() => {
    const stop = new AbortController();
    let version: number | null = null, busy = false;
    const load = async () => {
      busy = true;
      try {
        const { data } = await api.get<StudyDetail>(problemUrl(problem.id), { signal: stop.signal });
        version = data.version;
        show(data);
        api.get<StudyReview[]>(`${problemUrl(problem.id)}/reviews`, { signal: stop.signal }).then(r => setReviews(r.data)).catch(() => {});
        setFailed(0);
      } finally { busy = false; }
    };
    load().catch(error => { if (!stop.signal.aborted) setFailed(error?.response?.status || -1); });
    const leave = live.listen(async latest => { if (!busy && latest !== version) await load(); });
    return () => { stop.abort(); leave(); };
  }, [problem.id, live, attempt]);

  const groups = groupByWeek(study.problems);
  const week = fromCode(params.get('w'), groups.map(g => g.week));
  // 전체 목록에서 들어왔으면 그 문제의 주차 안에서 앞뒤로 넘긴다
  const list = groups.find(g => g.week === (week || problemWeeks(problem)[0]))?.problems || [];
  const at = list.findIndex(p => p.id === problem.id);
  const url = safeUrl(problem.url), platform = platformOf(problem);
  const solutions = detail?.solutions || [];
  // 푼 사람을 앞에 둔다. 순서는 문제를 연 때로 정해서, 보는 중에 누가 풀어도 칸이 자리를 바꾸지 않는다
  const participants = study.members.filter(name => attendsProblem(problem, study.starts?.[name]) && attendsWeek(week, study.starts?.[name]));
  const [orderedPeople] = useState(() => [...study.members].sort((a, b) => +problem.solved.includes(b) - +problem.solved.includes(a)));
  const people = [...orderedPeople.filter(name => participants.includes(name)), ...participants.filter(name => !orderedPeople.includes(name))];
  const who = fromCode(params.get('m'), people);
  // 한눈에 보기도 주소에 둬서 뒤로 가기로 닫히고, 켠 채로 앞뒤 문제로 넘어간다
  const wall = params.get('f') === '1', opener = useRef<HTMLButtonElement>(null), wasOpen = useRef(false);
  const wallPath = (p: StudyProblem) => `${problemPath(p, { week, who })}&f=1`;
  const openWall = () => {
    navigate(wallPath(problem), { state: { opened: true } });
    // 전체화면을 막아 둔 기기에서는 창 안에 가득 채운다
    document.documentElement.requestFullscreen?.().catch(() => {});
  };
  // Esc 한 번에 닫기가 두 번 불릴 수 있어, 이미 떠나는 중이면 더 움직이지 않는다
  const leaving = useRef(false), unsaved = useRef(new Set<string>());
  const closeWall = () => {
    if (leaving.current) return;
    leaving.current = true;
    // 여기서 열었으면 뒤로 가서, 같은 문제가 방문 기록에 두 번 남지 않게 한다
    if (state?.opened) navigate(-1); else navigate(problemPath(problem, { week, who }), { replace: true });
  };
  const moveWall = (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return; // 새 탭으로 여는 것은 이 화면을 떠나지 않는다
    if (unsaved.current.size && !window.confirm('고친 내용을 버리고 다른 문제로 넘어갈까요?')) event.preventDefault();
    else leaving.current = true;
  };
  useEffect(() => {
    leaving.current = false;
    if (!wall && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (!wall && wasOpen.current) opener.current?.focus();
    wasOpen.current = wall;
  }, [wall]);
  const pick = (name: string) => navigate(problemPath(problem, { week, who: name }), { replace: true });

  return <div className="as-page fade-in">
    <Link to={studyLink({ week, semester: semesterOf(problem) })} className="back-link">← 문제 목록</Link>
    <header className="as-head">
      <h1>{cleanTitle(problem) || '제목 없음'}</h1>
      {platform.name && <code>{platform.name} {platform.number}</code>}
      <span>{problemWeeks(problem).join(', ')}</span>
      {problem.level && <span>{problem.level}</span>}
      <span>{solvedCount(problem, people)} / {people.length}명 풀었어요</span>
      {url && <a href={url} target="_blank" rel="noopener noreferrer">문제 보기 ↗</a>}
    </header>
    {!detail ? failed ? <Failed status={failed} retry={() => { setFailed(0); setAttempt(n => n + 1); }} /> : <Loading /> : <>
      <div className="as-tabs" role="group" aria-label="사람">
        {['', ...people].map(name => {
          const ok = solutions.some(s => s.member === name && s.solved);
          return <button key={name} type="button" className={`${name ? colorOf(study.members, name) : ''}${name === who ? ' on' : ''}`} aria-pressed={name === who} aria-label={name ? `${name}, ${ok ? '풀었음' : '아직'}` : undefined} onClick={() => pick(name)}>{name && <i className={ok ? 'ok' : ''} />}{name || '나란히 보기'}</button>;
        })}
        <button ref={opener} type="button" className="as-wall-open" onClick={openWall}>{people.length}명 전체화면</button>
      </div>
      {/* 고치던 글이 사라지지 않게, 고르지 않은 사람의 칸은 없애지 않고 숨긴다 */}
      <div className={`as-codes n${who ? 1 : Math.min(people.length, 2)}`}>
        {people.map(name => <Solution key={name} problemId={problem.id} member={name} hidden={!!who && name !== who}
          solution={solutions.find(s => s.member === name)} editable={study.editable} solutionEditable={study.solutionEditable ?? false} onWide={() => pick(who ? '' : name)} wide={!!who}
          reviews={reviews.filter(r => r.member === name)} members={study.members} onReviews={next => { setReviews(next); live.refresh(); }}
          onSaved={next => { show(next); live.refresh(); }} onStale={live.refresh} unsaved={unsaved} />)}
      </div>
    </>}
    {wall && <Wall title={cleanTitle(problem) || '제목 없음'} people={people} members={study.members} solutions={detail && solutions}
      previous={list[at - 1] && wallPath(list[at - 1])} next={at >= 0 && list[at + 1] ? wallPath(list[at + 1]) : undefined}
      onMove={moveWall} onClose={closeWall} />}
    {at >= 0 && list.length > 1 && <nav className="as-move" aria-label="같은 주차 문제">
      {list[at - 1] ? <Link to={problemPath(list[at - 1], { week, who })}>← {cleanTitle(list[at - 1])}</Link> : <span />}
      {list[at + 1] && <Link to={problemPath(list[at + 1], { week, who })}>{cleanTitle(list[at + 1])} →</Link>}
    </nav>}
  </div>;
}

// 모두의 코드를 한 화면에 펼친다. 칸마다 따로 밀어 보고, 고치기와 리뷰는 원래 화면에서 한다
function Wall({ title, people, members, solutions, previous, next, onMove, onClose }: {
  title: string; people: string[]; members: string[]; solutions: StudySolution[] | null; previous?: string; next?: string; onMove: (event: MouseEvent) => void; onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useLayoutEffect(() => {
    const root = document.getElementById('root'), { overflow } = document.body.style;
    root?.setAttribute('inert', '');
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    const key = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') close.current(); };
    const screen = () => { if (!document.fullscreenElement) close.current(); };
    document.addEventListener('keydown', key);
    document.addEventListener('fullscreenchange', screen);
    return () => {
      root?.removeAttribute('inert');
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', key);
      document.removeEventListener('fullscreenchange', screen);
    };
  }, []);

  // 칸은 코드가 있는 사람 수에 맞춰 나누고, 아직인 사람은 위에 이름만 적는다
  const codesOf = (name: string) => visibleStudyCodes(solutions?.find(s => s.member === name)?.codes);
  const done = people.filter(name => codesOf(name).length), waiting = people.filter(name => !codesOf(name).length);

  return createPortal(<div ref={box} className="as-wall" role="dialog" aria-modal="true" aria-label={`${title} 모두의 코드`} tabIndex={-1}>
    <header>
      <h2>{title}</h2>
      {solutions && waiting.length > 0 && <p>아직 {waiting.join(', ')}</p>}
      {previous && <Link className="as-btn" to={previous} replace onClick={onMove}>← 이전 문제</Link>}
      {next && <Link className="as-btn" to={next} replace onClick={onMove}>다음 문제 →</Link>}
      <button type="button" className="as-btn" onClick={onClose}>닫기</button>
    </header>
    {!solutions ? <Loading /> : !done.length ? <p className="as-none">아직 아무도 안 풀었어요</p> : <div className={`as-wall-grid n${done.length === 4 ? 2 : Math.min(done.length, 3)}`}>{done.map(name => (
      <section key={name} className={colorOf(members, name)} aria-label={`${name} 코드`}>
        <h3><i />{name}</h3>
        <div className={codesOf(name).length > 1 ? 'as-code-stack' : undefined}>{codesOf(name).map((c, index, codes) =>
          <CodeBlock key={c.id} code={c} member={name} number={codes.length > 1 ? index + 1 : undefined} marked={NO_LINES} picked={null} />)}</div>
      </section>
    ))}</div>}
  </div>, document.body);
}

function CodeBlock({ code, member, number, marked, picked, onPick }: { code: StudyCode; member: string; number?: number; marked: Set<number>; picked: number | null; onPick?: (line: number) => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code.text); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch { setCopied(false); }
  };
  return <div className="as-code">
    <div className="as-code-head"><b>{code.label || (number ? `코드 ${number}` : '')}</b><span>{code.language} {tokenLines(code.text).length}줄</span><button type="button" className="as-btn" onClick={copy}>{copied ? '복사됨' : '복사'}</button></div>
    <pre className={`algo-code${onPick ? ' pick' : ''}`} tabIndex={0} aria-label={`${member} 코드${number ? ` ${number}` : ''}`} onClick={onPick && (event => {
      const row = (event.target as HTMLElement).closest<HTMLElement>('.algo-code > span');
      // 줄 번호를 눌렀을 때만. 코드를 긁어 복사하는 것은 막지 않는다
      if (row && event.clientX - row.getBoundingClientRect().left < 46) onPick([...row.parentElement.children].indexOf(row) + 1);
    })}>{tokenLines(code.text).map((line, n) => <span key={n} className={`${marked.has(n + 1) ? 'has' : ''}${picked === n + 1 ? ' on' : ''}`.trim() || undefined}>{line.length ? <CodeTokens tokens={line} /> : ' '}</span>)}</pre>
  </div>;
}

function Note({ title, text }: { title: string; text?: string }) {
  if (!text?.trim()) return null;
  return <div className="as-note"><h3>{title}</h3><div className="notes-markdown"><Markdown remarkPlugins={[remarkGfm]}>{studyMarkdown(text)}</Markdown></div></div>;
}

// 한 사람의 풀이. 고치기를 누르면 그때의 내용으로 편집 칸을 열고, 그 뒤에 노션이 바뀌어도 쓰던 글은 건드리지 않는다
function Solution({ problemId, member, solution, editable, solutionEditable, hidden, wide, onWide, reviews, members, onReviews, onSaved, onStale, unsaved }: {
  reviews: StudyReview[]; members: string[]; onReviews: (reviews: StudyReview[]) => void;
  wide: boolean; onWide: () => void;
  problemId: string; member: string; solution?: StudySolution; editable: boolean; solutionEditable: boolean; hidden: boolean; unsaved: RefObject<Set<string>>;
  onSaved: (detail: StudyDetail) => void; onStale: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const codes = visibleStudyCodes(solution?.codes);
  const codeViews = codes.map((code, index) => <ReviewedCode key={code.id} code={code} problemId={problemId}
    member={member} number={codes.length > 1 ? index + 1 : undefined} members={members} editable={editable}
    reviews={reviews.filter(r => r.codeId === code.id)} onReviews={onReviews} />);
  const tags = [['결과', solution?.result], ['걸린 시간', solution?.timeSpent], ['복잡도', solution?.complexity]].filter(([, value]) => value);
  const action = solution?.codes.some(code => code.text.trim()) || solution?.retro ? '고치기' : '코드 올리기';
  const close = () => setEditing(false), wasEditing = useRef(false);
  useEffect(() => {
    if (!editing && wasEditing.current) opener.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  return <section className="algo-sol" aria-label={`${member} 풀이`} hidden={hidden}>
    <div className="algo-sol-head">
      <b>{member}</b><span role="status">{!editing && (solution?.syncState === 'local' ? '웹에 저장됨' : saved && '저장했어요')}</span>
      {codes.length > 0 && !editing && <button type="button" className="as-btn" aria-label={`${member} ${wide ? '나란히 보기' : '크게 보기'}`} onClick={onWide}>{wide ? '나란히 보기' : '크게 보기'}</button>}
      {solutionEditable && !editing && <button ref={opener} type="button" className="as-btn" aria-label={`${member} ${action}`} onClick={() => { setSaved(false); setEditing(true); }}>{action}</button>}
    </div>
    {editing ? <Editor problemId={problemId} member={member} solution={solution} onStale={onStale} onClose={close} unsaved={unsaved}
      onSaved={next => { setSaved(true); onSaved(next); close(); }} /> : <>
      {tags.length > 0 && <p className="as-tags">{tags.map(([label, value]) => <span key={label}>{label} {value}</span>)}</p>}
      {codes.length > 1 ? <div className="as-code-stack" role="group" aria-label={`${member}의 코드 ${codes.length}개`}>{codeViews}</div> : codeViews}
      {!codes.length && <p className="as-none">아직 안 풀었어요</p>}
      <Note title="전략" text={solution?.strategy} />
      <Note title="회고" text={solution?.retro} />
    </>}
  </section>;
}

// 코드 하나와 그 아래 리뷰. 줄 번호를 누르면 그 줄에 리뷰를 쓴다
function ReviewedCode({ code, problemId, member, number, members, editable, reviews, onReviews }: {
  code: StudyCode; problemId: string; member: string; number?: number; members: string[]; editable: boolean; reviews: StudyReview[]; onReviews: (reviews: StudyReview[]) => void;
}) {
  const id = useId();
  const [writing, setWriting] = useState(false);
  const [line, setLine] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [author, setAuthor] = useState(() => { try { return fromList(localStorage.getItem(NAME_KEY), members); } catch { return ''; } });
  const [busy, setBusy] = useState<'' | 'ai' | 'save' | 'remove'>('');
  const [askCode, setAskCode] = useState(false);
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const lines = code.text.split('\n');
  // 코드가 바뀌어 줄이 밀렸으면 줄 번호 대신 그때 고른 내용만 보여 준다
  const placed = (r: StudyReview) => r.line !== null && lines[r.line - 1]?.trim() === r.quote;
  const mine = reviews.find(r => r.ai);
  const open = (next: number | null) => { setLine(next); setWriting(true); requestAnimationFrame(() => box.current?.focus()); };

  const send = async (kind: 'ai' | 'save' | 'remove', path: string, body?: unknown) => {
    const secret = pass.trim() || storedCode();
    if (!/^[\x20-\x7e]*$/.test(secret)) { setError('편집 코드가 맞지 않아요. 다시 확인해 주세요.'); return false; }
    setBusy(kind);
    setError('');
    try {
      const { data } = await withCode(secret, headers => api.request<StudyReview[]>({ method: kind === 'remove' ? 'delete' : 'post', url: `${problemUrl(problemId)}/reviews${path}`, data: body,
        headers, timeout: 60000 }));
      setAskCode(false);
      onReviews(data);
      return true;
    } catch (failure) {
      const data = failure?.response?.data, first = data?.code === 'ALGORITHM_EDIT_CODE_WRONG' && !secret;
      if (data?.code === 'ALGORITHM_EDIT_CODE_WRONG') { setPass(''); setAskCode(true); }
      setError(first ? '편집 코드를 적고 다시 눌러 주세요.' : data?.error || '리뷰를 처리하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
      return false;
    } finally { setBusy(''); }
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !text.trim() || !author) return;
    if (await send('save', '', { member, codeId: code.id, line, author, body: text })) {
      try { localStorage.setItem(NAME_KEY, author); } catch { /* 저장이 막힌 브라우저에서는 매번 고른다 */ }
      setText(''); setLine(null); setWriting(false);
    }
  };

  return <>
    <CodeBlock code={code} member={member} number={number} marked={new Set(reviews.filter(placed).map(r => r.line))} picked={writing ? line : null} onPick={editable ? open : undefined} />
    {(editable || reviews.length > 0) && <div className="as-review" role="group" aria-label={`${member} 코드 리뷰`}>
      <div className="as-review-head"><h3>리뷰 {reviews.length}</h3>
        {editable && !writing && <button type="button" className="as-btn" onClick={() => open(null)}>리뷰 쓰기</button>}
        {editable && (!mine || mine.stale) && <button type="button" className="as-btn main" disabled={!!busy} onClick={() => send('ai', '/ai', { member, codeId: code.id })}>{busy === 'ai' ? 'AI가 보는 중' : mine ? 'AI 리뷰 다시 받기' : 'AI 리뷰 받기'}</button>}
      </div>
      {reviews.length > 0 && <ul>{reviews.map(r => <li key={r.id} className={r.ai ? 'ai' : ''}>
        <p><b>{r.ai ? 'AI 리뷰' : r.author}</b>{r.stale && <span>코드가 바뀌기 전 리뷰</span>}{placed(r) && <span>{r.line}번째 줄</span>}
          {!r.ai && r.removable && editable && <button type="button" disabled={!!busy} aria-label={`${r.author} 리뷰 지우기`} onClick={() => { if (window.confirm('이 리뷰를 지울까요?')) send('remove', `/${r.id}`); }}>지우기</button>}</p>
        {r.quote && <code>{r.quote}</code>}
        <div className="notes-markdown"><Markdown remarkPlugins={[remarkGfm]} disallowedElements={['img', 'a']} unwrapDisallowed>{r.ai ? r.body : studyMarkdown(r.body)}</Markdown></div>
      </li>)}</ul>}
      {writing && <form className="as-edit" onSubmit={save} aria-label={`${member} 코드에 리뷰 쓰기`}>
        <div className="as-pair">
          <div className="as-field"><label htmlFor={`${id}-author`}>내 이름</label>
            <select id={`${id}-author`} value={author} onChange={e => setAuthor(e.target.value)}><option value="">고르기</option>{members.map(x => <option key={x}>{x}</option>)}</select></div>
          <div className="as-field"><label htmlFor={`${id}-line`}>줄</label>
            <select id={`${id}-line`} value={line ?? ''} onChange={e => setLine(Number(e.target.value) || null)}><option value="">코드 전체</option>
              {lines.map((x, i) => <option key={i} value={i + 1}>{i + 1} {x.trim().slice(0, 40)}</option>)}</select></div>
        </div>
        <div className="as-field"><label htmlFor={`${id}-text`}>리뷰</label>
          <textarea ref={box} id={`${id}-text`} rows={4} maxLength={4000} value={text} onChange={e => setText(e.target.value)} /></div>
        <div className="as-actions">
          <button type="submit" className="as-btn main" disabled={!!busy || !text.trim() || !author}>{busy === 'save' ? '남기는 중' : '리뷰 남기기'}</button>
          <button type="button" className="as-btn" onClick={() => { if (!text.trim() || window.confirm('쓰던 리뷰를 버릴까요?')) { setWriting(false); setText(''); setLine(null); } }}>취소</button>
        </div>
      </form>}
      {askCode && <div className="as-edit"><div className="as-field"><label htmlFor={`${id}-pass`}>편집 코드</label>
        <input id={`${id}-pass`} type="password" autoComplete="off" value={pass} onChange={e => setPass(e.target.value)} /></div></div>}
      {error && <p className="as-error" role="alert">{error}</p>}
    </div>}
  </>;
}

interface Draft { id: string | null; label: string; text: string; language: string; dirty: boolean }

function Editor({ problemId, member, solution, onSaved, onClose, onStale, unsaved }: {
  problemId: string; member: string; solution?: StudySolution; unsaved: RefObject<Set<string>>;
  onSaved: (detail: StudyDetail) => void; onClose: () => void; onStale: () => void;
}) {
  const id = useId();
  // 여는 순간의 내용. 뒤에서 새로 받은 내용은 여기에 넣지 않는다
  const [start] = useState(solution);
  const [drafts, setDrafts] = useState<Draft[]>(() => (start?.codes.length ? start.codes : [undefined]).map((c, i) => (
    { id: c?.id ?? null, label: c?.label || `코드 ${i + 1}`, text: c?.text ?? '', language: startLanguage(c), dirty: false })));
  const [at, setAt] = useState(() => Math.max(0, drafts.findIndex(d => d.text.trim())));
  const [retro, setRetro] = useState(start?.retro ?? '');
  const base = useRef(start?.base ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const leaving = useRef(false);
  const retroEditable = start?.retroEditable ?? true;
  const now = drafts[at];
  const dirty = drafts.some(d => d.dirty) || retro !== (start?.retro ?? '');

  useEffect(() => {
    if (!dirty) return;
    const names = unsaved.current;
    names.add(member);
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => { names.delete(member); window.removeEventListener('beforeunload', warn); };
  }, [dirty, member, unsaved]);

  const change = (next: Partial<Draft>) => setDrafts(all => all.map((d, i) => (i === at ? { ...d, ...next, dirty: true } : d)));
  // Tab은 들여쓰기. Esc를 먼저 누르면 다음 Tab은 원래대로 칸을 벗어난다
  const indent = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') { leaving.current = true; return; }
    if (event.key === 'Tab' && !event.shiftKey && !leaving.current && !saving) {
      event.preventDefault();
      const box = event.currentTarget, { selectionStart, selectionEnd, value } = box;
      // execCommand로 넣어야 되돌리기(Ctrl+Z)가 이어진다
      if (!document.execCommand('insertText', false, '\t')) {
        change({ text: `${value.slice(0, selectionStart)}\t${value.slice(selectionEnd)}` });
        requestAnimationFrame(() => box.setSelectionRange(selectionStart + 1, selectionStart + 1));
      }
    }
    if (event.key !== 'Shift') leaving.current = false;
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      let result: StudyDetail | null = null;
      // 여러 칸을 고쳤으면 하나씩 저장하고, 앞에서 저장한 결과를 다음 저장의 기준으로 쓴다
      const changed = drafts.filter(d => d.dirty);
      for (const draft of changed.length ? changed : [now]) {
        const body: StudyEdit = { member, codeId: draft.id, code: draft.text, language: draft.language, retro: retroEditable ? retro : null, base: base.current };
        const { data } = await api.put<StudyDetail>(problemUrl(problemId), body, { headers: membershipHeaders(), timeout: 60000 });
        base.current = data.solutions.find(s => s.member === member)?.base ?? base.current;
        result = data;
      }
      onSaved(result);
    } catch (failure) {
      const data = failure?.response?.data;
      if (data?.code === 'ALGORITHM_EDIT_CONFLICT') onStale();
      setError(data?.error || '저장됐는지 확인하지 못했어요. 잠시 뒤 다시 저장해 주세요.');
      setSaving(false);
    }
  };
  const cancel = () => { if (!dirty || window.confirm('고친 내용을 버릴까요?')) onClose(); };

  return <form className="as-edit" onSubmit={save} aria-label={`${member} 풀이 고치기`}>
    {drafts.length > 1 && <div className="as-tabs" role="group" aria-label="코드 고르기">
      {drafts.map((d, i) => <button key={d.id} type="button" className={i === at ? 'on' : ''} aria-pressed={i === at} onClick={() => setAt(i)}>{d.label}</button>)}
    </div>}
    <div className="as-field"><label htmlFor={`${id}-lang`}>언어</label>
      <select id={`${id}-lang`} value={now.language} disabled={saving} onChange={e => change({ language: e.target.value })}>
        {peopleOf(LANGUAGES, [now.language]).map(l => <option key={l}>{l}</option>)}
      </select></div>
    <div className="as-field"><label htmlFor={`${id}-code`}>코드<span className="sr-only">, Esc를 누른 뒤 Tab을 누르면 칸을 벗어나요</span></label>
      <textarea id={`${id}-code`} className="as-code-input" rows={16} wrap="off" autoFocus spellCheck={false} autoCapitalize="off" autoCorrect="off" readOnly={saving}
        value={now.text} onChange={e => change({ text: e.target.value })} onKeyDown={indent} onBlur={() => { leaving.current = false; }} /></div>
    {retroEditable ? <div className="as-field"><label htmlFor={`${id}-retro`}>회고</label>
      <textarea id={`${id}-retro`} rows={6} readOnly={saving} value={retro} onChange={e => setRetro(e.target.value)} /></div>
      : <p className="as-line">회고는 여기서 고칠 수 없어요</p>}
    {error && <p className="as-error" role="alert">{error}</p>}
    <div className="as-actions">
      <button type="submit" className="as-btn main" disabled={saving || !dirty}>{saving ? '저장 중' : '저장'}</button>
      <button type="button" className="as-btn" disabled={saving} onClick={cancel}>취소</button>
    </div>
  </form>;
}
