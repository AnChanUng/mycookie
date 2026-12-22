import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, KeyboardEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api from '../api';
import { HubHead } from '../components/HubList';
import { CodeTokens } from '../components/Code';
import { tokenLines } from '../codeTokens';
import { LANGUAGES, cleanTitle, everyoneSolved, fromCode, groupByWeek, peopleOf, platformOf, problemWeeks, safeUrl, shortName, solvedCount, startLanguage, studyLink, studyMarkdown, sharedCode } from '../algorithmStudy';
import type { Study, StudyCode, StudyDetail, StudyEdit, StudyProblem, StudySolution } from '../algorithmStudy';
import './AlgorithmStudyPage.css';

// 알고리즘 스터디 풀이. 목록은 주차별로 누가 풀었는지, 문제를 누르면 사람별 코드를 나란히 본다.
// 고른 문제, 주차, 사람은 짧은 코드로 주소 쿼리에 둬서, 이름은 드러나지 않으면서 링크로 나눌 수 있다
const POLL_MS = 5000;
const CODE_KEY = 'study-edit-code';
const problemUrl = (id: string) => `/algorithm/problems/${encodeURIComponent(id)}`;
const problemPath = (problem: StudyProblem, values: { week?: string; who?: string }) => studyLink({ ...values, problem: problem.id });

// 한 번 맞게 넣은 기기에서는 다시 묻지 않는다
const storedCode = () => { try { return localStorage.getItem(CODE_KEY) || ''; } catch { return ''; } };
function storeCode(code: string) {
  try { if (code) localStorage.setItem(CODE_KEY, code); else localStorage.removeItem(CODE_KEY); } catch { /* 저장이 막힌 브라우저에서는 매번 묻는다 */ }
}

type Listener = (version: number) => Promise<void>;
interface Live { listen: (listener: Listener) => () => void; refresh: () => void }

export default function AlgorithmStudyPage() {
  const [study, setStudy] = useState<Study | null>(null);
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

  // 스터디원에게 준 링크(주소 뒤 #코드)로 들어오면 코드를 기억하고, 주소창에서는 바로 지운다
  useEffect(() => {
    const shared = sharedCode(hash);
    if (!shared) return;
    storeCode(shared);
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
  if (!code) return params.get('v') ? <PeopleList study={study} /> : <ProblemList study={study} />;
  const problem = study.problems.find(p => p.id === fromCode(code, study.problems.map(x => x.id)));
  if (!problem) return <div className="empty"><p>이 문제를 찾지 못했어요.</p><Link className="as-btn" to={studyLink({})}>목록으로</Link></div>;
  return <ProblemView key={problem.id} study={study} problem={problem} live={live} />;
}

const Loading = () => <div className="loading"><div className="loading-spinner" />불러오는 중...</div>;
function Failed({ status, retry }: { status: number; retry: () => void }) {
  return <div className="empty"><p>{status === 503 ? '아직 준비 중이에요.' : '풀이를 불러오지 못했어요.'}</p><button type="button" className="as-btn" onClick={retry}>다시 불러오기</button></div>;
}

function StudyTabs({ people }: { people: boolean }) {
  return <nav className="as-tabs as-nav" aria-label="스터디">
    <Link to={studyLink({})} className={people ? '' : 'on'} aria-current={people ? undefined : 'page'}>문제</Link>
    <Link to={studyLink({ people: true })} className={people ? 'on' : ''} aria-current={people ? 'page' : undefined}>사람별</Link>
  </nav>;
}

function ProblemList({ study }: { study: Study }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [platform, setPlatform] = useState('');
  const [word, setWord] = useState('');
  const { members, problems } = study;
  const groups = groupByWeek(problems);
  const week = fromCode(params.get('w'), groups.map(g => g.week)), who = fromCode(params.get('m'), members);
  const change = (next: { week?: string; who?: string }) => navigate(studyLink({ week, who, ...next }), { replace: true });
  // 최근 주차부터 한 번씩만. 주차가 둘인 문제는 앞선 주차 자리에 둔다
  const ordered = [...new Set(groups.flatMap(g => g.problems))];
  const platforms = [...new Set(problems.map(p => platformOf(p).name).filter(Boolean))].sort();
  const find = word.trim().toLowerCase();
  const list = ordered.filter(p => (!week || problemWeeks(p).includes(week)) && (!platform || platformOf(p).name === platform) && (!who || p.solved.includes(who))
    && (!find || `${p.title} ${cleanTitle(p)} ${platformOf(p).number}`.toLowerCase().includes(find)));

  return <div className="as-page fade-in">
    <HubHead title="알고리즘 스터디" lede="SSAFY 16기, 주차별로 푼 문제와 코드" stats={[
      { label: '문제', value: problems.length }, { label: '모두 푼 문제', value: problems.filter(p => everyoneSolved(p, members)).length },
    ]} />
    <StudyTabs people={false} />
    <div className="as-filters">
      <select aria-label="플랫폼" value={platform} onChange={e => setPlatform(e.target.value)}><option value="">전체 플랫폼</option>{platforms.map(x => <option key={x}>{x}</option>)}</select>
      <select aria-label="주차" value={week} onChange={e => change({ week: e.target.value })}><option value="">전체 주차</option>{groups.map(g => <option key={g.week}>{g.week}</option>)}</select>
      <select aria-label="푼 사람" value={who} onChange={e => change({ who: e.target.value })}><option value="">전체 사람</option>{members.map(x => <option key={x}>{x}</option>)}</select>
      <input type="search" aria-label="문제 찾기" placeholder="문제 제목 / 번호 검색" value={word} onChange={e => setWord(e.target.value)} />
      <span className="as-total" role="status">{list.length} / {problems.length}문제</span>
    </div>
    <div className="as-table">
      <div className="as-row head" aria-hidden="true"><span>문제</span><span>플랫폼</span><span>주차</span><span>푼 사람</span><span>인원</span></div>
      {list.map(p => {
        const { name, number } = platformOf(p);
        return <div key={p.id} className="as-row">
          <Link className="as-title" to={problemPath(p, { week, who: '' })}>{cleanTitle(p) || '제목 없음'}</Link>
          <span className="as-where">{name && <code>{name} {number}</code>}</span>
          <span className="as-weeks">{problemWeeks(p).join(', ')}</span>
          <span className="as-faces" role="group" aria-label={`${p.title} 풀이`}>{members.map(person => {
            const ok = p.solved.includes(person);
            return <Link key={person} className={ok ? 'as-face ok' : 'as-face'} title={person} to={problemPath(p, { week, who: person })} aria-label={`${person}, ${ok ? '풀었음' : '아직'}`}>{shortName(person)}</Link>;
          })}</span>
          <b className="as-count">{solvedCount(p, members)} / {members.length}</b>
        </div>;
      })}
      {!list.length && <p className="as-none">맞는 문제가 없어요</p>}
    </div>
  </div>;
}

function PeopleList({ study }: { study: Study }) {
  const { members, problems } = study;
  const groups = groupByWeek(problems), latest = groups[0];
  const weeks = groups.filter(g => /^\d+주차$/.test(g.week)).reverse();
  const newest = [...new Set(groups.flatMap(g => g.problems))];
  return <div className="as-page fade-in">
    <HubHead title="알고리즘 스터디" lede="SSAFY 16기, 주차별로 푼 문제와 코드" stats={[{ label: '문제', value: problems.length }, { label: '스터디원', value: members.length }]} />
    <StudyTabs people />
    <div className="as-cards">{members.map(name => {
      const solved = newest.filter(p => p.solved.includes(name)), now = latest?.problems.filter(p => p.solved.includes(name)).length || 0;
      const rate = problems.length ? Math.round(solved.length / problems.length * 100) : 0;
      return <section key={name} className="as-card" aria-label={name}>
        <header>
          <div><h2>{name}</h2>{latest && <p className={now === latest.problems.length ? 'done' : ''}>{latest.week} {now} / {latest.problems.length}</p>}</div>
          <div className="as-ring" style={{ '--rate': `${rate}%` } as CSSProperties} role="img" aria-label={`전체 ${problems.length}문제 중 ${solved.length}문제, ${rate}%`}><b>{solved.length}</b><small>{rate}%</small></div>
        </header>
        <div className="as-grid" role="group" aria-label={`${name} 주차별 풀이`}>{weeks.map(g => {
          const count = g.problems.filter(p => p.solved.includes(name)).length, label = `${g.week} ${count} / ${g.problems.length}`;
          return <Link key={g.week} to={studyLink({ week: g.week })} title={label} aria-label={label}>
            {g.problems.map(p => <i key={p.id} className={p.solved.includes(name) ? 'ok' : ''} />)}<span>{parseInt(g.week, 10)}</span>
          </Link>;
        })}</div>
        {solved.length > 0 && <ul aria-label="최근 푼 문제">{solved.slice(0, 3).map(p => <li key={p.id}><Link to={problemPath(p, { week: '', who: name })}><b>{cleanTitle(p)}</b><span>{problemWeeks(p)[0]}</span></Link></li>)}</ul>}
        <Link className="as-more" to={studyLink({ who: name })}>푼 문제 모두 보기 →</Link>
      </section>;
    })}</div>
  </div>;
}

function ProblemView({ study, problem, live }: { study: Study; problem: StudyProblem; live: Live }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [detail, setDetail] = useState<StudyDetail | null>(null);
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
        setFailed(0);
      } finally { busy = false; }
    };
    load().catch(error => { if (!stop.signal.aborted) setFailed(error?.response?.status || -1); });
    const leave = live.listen(async latest => { if (!busy && latest !== version) await load(); });
    return () => { stop.abort(); leave(); };
  }, [problem.id, live, attempt]);

  const groups = groupByWeek(study.problems);
  const week = fromCode(params.get('w'), groups.map(g => g.week));
  const list = groups.find(g => g.week === week)?.problems || [];
  const at = list.findIndex(p => p.id === problem.id);
  const url = safeUrl(problem.url), platform = platformOf(problem);
  const solutions = detail?.solutions || [];
  // 푼 사람을 앞에 둔다. 순서는 문제를 연 때로 정해서, 보는 중에 누가 풀어도 칸이 자리를 바꾸지 않는다
  const [people] = useState(() => [...study.members].sort((a, b) => +problem.solved.includes(b) - +problem.solved.includes(a)));
  const who = fromCode(params.get('m'), people);
  const pick = (name: string) => navigate(problemPath(problem, { week, who: name }), { replace: true });

  return <div className="as-page fade-in">
    <Link to={studyLink({ week })} className="back-link">← 문제 목록</Link>
    <header className="as-head">
      <h1>{cleanTitle(problem) || '제목 없음'}</h1>
      {platform.name && <code>{platform.name} {platform.number}</code>}
      <span>{problemWeeks(problem).join(', ')}</span>
      {problem.level && <span>{problem.level}</span>}
      <span>{solvedCount(problem, study.members)} / {study.members.length}명 풀었어요</span>
      {url && <a href={url} target="_blank" rel="noopener noreferrer">문제 보기 ↗</a>}
    </header>
    {!detail ? failed ? <Failed status={failed} retry={() => { setFailed(0); setAttempt(n => n + 1); }} /> : <Loading /> : <>
      <div className="as-tabs" role="group" aria-label="사람">
        {['', ...people].map(name => {
          const ok = solutions.some(s => s.member === name && s.solved);
          return <button key={name} type="button" className={name === who ? 'on' : ''} aria-pressed={name === who} aria-label={name ? `${name}, ${ok ? '풀었음' : '아직'}` : undefined} onClick={() => pick(name)}>{ok && '✓ '}{name || '나란히 보기'}</button>;
        })}
      </div>
      {/* 고치던 글이 사라지지 않게, 고르지 않은 사람의 칸은 없애지 않고 숨긴다 */}
      <div className={`as-codes n${who ? 1 : Math.min(people.length, 2)}`}>
        {people.map(name => <Solution key={name} problemId={problem.id} member={name} hidden={!!who && name !== who}
          solution={solutions.find(s => s.member === name)} editable={study.editable} onWide={() => pick(who ? '' : name)} wide={!!who}
          onSaved={next => { show(next); live.refresh(); }} onStale={live.refresh} />)}
      </div>
    </>}
    {at >= 0 && list.length > 1 && <nav className="as-move" aria-label="같은 주차 문제">
      {list[at - 1] ? <Link to={problemPath(list[at - 1], { week, who })}>← {cleanTitle(list[at - 1])}</Link> : <span />}
      {list[at + 1] && <Link to={problemPath(list[at + 1], { week, who })}>{cleanTitle(list[at + 1])} →</Link>}
    </nav>}
  </div>;
}

function CodeBlock({ code, member }: { code: StudyCode; member: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code.text); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch { setCopied(false); }
  };
  return <div className="as-code">
    <div className="as-code-head"><b>{code.label}</b><span>{code.language} {tokenLines(code.text).length}줄</span><button type="button" className="as-btn" onClick={copy}>{copied ? '복사됨' : '복사'}</button></div>
    <pre className="algo-code" tabIndex={0} aria-label={`${member} 코드`}>{tokenLines(code.text).map((line, n) => <span key={n}>{line.length ? <CodeTokens tokens={line} /> : ' '}</span>)}</pre>
  </div>;
}

function Note({ title, text }: { title: string; text?: string }) {
  if (!text?.trim()) return null;
  return <div className="as-note"><h3>{title}</h3><div className="notes-markdown"><Markdown remarkPlugins={[remarkGfm]}>{studyMarkdown(text)}</Markdown></div></div>;
}

// 한 사람의 풀이. 고치기를 누르면 그때의 내용으로 편집 칸을 열고, 그 뒤에 노션이 바뀌어도 쓰던 글은 건드리지 않는다
function Solution({ problemId, member, solution, editable, hidden, wide, onWide, onSaved, onStale }: {
  wide: boolean; onWide: () => void;
  problemId: string; member: string; solution?: StudySolution; editable: boolean; hidden: boolean;
  onSaved: (detail: StudyDetail) => void; onStale: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const codes = solution?.codes.filter(c => c.text.trim()) || [];
  const tags = [['결과', solution?.result], ['걸린 시간', solution?.timeSpent], ['복잡도', solution?.complexity]].filter(([, value]) => value);
  const action = codes.length || solution?.retro ? '고치기' : '코드 올리기';
  const close = () => { setEditing(false); requestAnimationFrame(() => opener.current?.focus()); };

  return <section className="algo-sol" aria-label={`${member} 풀이`} hidden={hidden}>
    <div className="algo-sol-head">
      <b>{member}</b><span role="status">{saved && !editing && '저장했어요'}</span>
      {codes.length > 0 && !editing && <button type="button" className="as-btn" aria-label={`${member} ${wide ? '나란히 보기' : '크게 보기'}`} onClick={onWide}>{wide ? '나란히 보기' : '크게 보기'}</button>}
      {editable && !editing && <button ref={opener} type="button" className="as-btn" aria-label={`${member} ${action}`} onClick={() => { setSaved(false); setEditing(true); }}>{action}</button>}
    </div>
    {editing ? <Editor problemId={problemId} member={member} solution={solution} onStale={onStale} onClose={close}
      onSaved={next => { setSaved(true); onSaved(next); close(); }} /> : <>
      {tags.length > 0 && <p className="as-tags">{tags.map(([label, value]) => <span key={label}>{label} {value}</span>)}</p>}
      {codes.map(c => <CodeBlock key={c.id} code={c} member={member} />)}
      {!codes.length && <p className="as-none">아직 안 풀었어요</p>}
      <Note title="전략" text={solution?.strategy} />
      <Note title="회고" text={solution?.retro} />
    </>}
  </section>;
}

interface Draft { id: string | null; label: string; text: string; language: string; dirty: boolean }

function Editor({ problemId, member, solution, onSaved, onClose, onStale }: {
  problemId: string; member: string; solution?: StudySolution;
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
  const [canEdit, setCanEdit] = useState(false);
  const [askCode, setAskCode] = useState(false);
  const [pass, setPass] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const leaving = useRef(false);
  const retroEditable = start?.retroEditable ?? true;
  const now = drafts[at];
  const dirty = drafts.some(d => d.dirty) || retro !== (start?.retro ?? '');

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // 코드를 한 번 맞게 넣은 계정으로 로그인했으면 어느 기기에서든 묻지 않는다
  useEffect(() => {
    const stop = new AbortController();
    api.get<{ canEdit: boolean }>('/algorithm/me', { signal: stop.signal })
      .then(({ data }) => { setCanEdit(data.canEdit); setAskCode(!data.canEdit && !storedCode()); })
      .catch(() => { if (!stop.signal.aborted) setAskCode(!storedCode()); });
    return () => stop.abort();
  }, []);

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
    const code = pass.trim() || storedCode();
    if (!code && !canEdit) { setAskCode(true); setError('편집 코드를 적어 주세요.'); return; }
    // 헤더에는 영문, 숫자, 기호만 실을 수 있다
    if (!/^[\x20-\x7e]*$/.test(code)) { setError('편집 코드가 맞지 않아요. 다시 확인해 주세요.'); return; }
    setSaving(true);
    setError('');
    try {
      let result: StudyDetail | null = null;
      // 여러 칸을 고쳤으면 하나씩 저장하고, 앞에서 저장한 결과를 다음 저장의 기준으로 쓴다
      const changed = drafts.filter(d => d.dirty);
      for (const draft of changed.length ? changed : [now]) {
        const body: StudyEdit = { member, codeId: draft.id, code: draft.text, language: draft.language, retro: retroEditable ? retro : null, base: base.current };
        const { data } = await api.put<StudyDetail>(problemUrl(problemId), body, { headers: code ? { 'X-Study-Code': code } : {}, timeout: 60000 });
        base.current = data.solutions.find(s => s.member === member)?.base ?? base.current;
        result = data;
      }
      if (code) storeCode(code);
      onSaved(result);
    } catch (failure) {
      const data = failure?.response?.data;
      if (data?.code === 'ALGORITHM_EDIT_CODE_WRONG') { storeCode(''); setPass(''); setAskCode(true); }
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
      : <p className="as-line">회고는 노션에서 고쳐 주세요</p>}
    {askCode && <div className="as-field"><label htmlFor={`${id}-pass`}>편집 코드</label>
      <input id={`${id}-pass`} type="password" autoComplete="off" readOnly={saving} value={pass} onChange={e => setPass(e.target.value)} /></div>}
    {error && <p className="as-error" role="alert">{error}</p>}
    <div className="as-actions">
      <button type="submit" className="as-btn main" disabled={saving || !dirty}>{saving ? '저장 중' : '저장'}</button>
      <button type="button" className="as-btn" disabled={saving} onClick={cancel}>취소</button>
    </div>
  </form>;
}
