import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { HubHead } from '../components/HubList';
import { CodeTokens } from '../components/Code';
import { tokenLines } from '../codeTokens';
import { PLATFORMS, VERDICTS, fromCode, groupByWeek, loadStudy, safeUrl, sourceUrl, studyLink, weekLabel } from '../algorithmStudy';
import type { Study, StudyEntry, StudyProblem } from '../algorithmStudy';
import './AlgorithmStudyPage.css';

// 알고리즘 스터디 풀이. 목록은 주차별, 문제를 누르면 사람별 코드를 나란히 본다.
// 고른 문제, 주차, 사람은 짧은 코드로 주소 쿼리에 둬서, 이름은 드러나지 않으면서 링크로 나눌 수 있다
const problemPath = (problem: StudyProblem, values: { week?: string; who?: string }) => studyLink({ ...values, problem: problem.key });
function useChoice(study: Study) {
  const [params] = useSearchParams();
  return {
    week: fromCode(params.get('w'), groupByWeek(study).map(g => g.week)),
    who: fromCode(params.get('m'), study.authors.map(a => a.id)),
  };
}

export default function AlgorithmStudyPage() {
  const [study, setStudy] = useState<Study | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const code = useSearchParams()[0].get('p');

  useEffect(() => {
    let alive = true;
    loadStudy().then(data => { if (alive) setStudy(data); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [attempt]);

  if (failed) return <div className="empty"><p>풀이를 불러오지 못했어요.</p><button type="button" className="as-btn" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>다시 불러오기</button></div>;
  if (!study) return <div className="loading"><div className="loading-spinner" />불러오는 중...</div>;
  if (!code) return <WeekList study={study} />;
  const problem = study.problems.find(p => p.key === fromCode(code, study.problems.map(x => x.key)));
  if (!problem) return <div className="empty"><p>이 문제를 찾지 못했어요.</p><Link className="as-btn" to={studyLink({})}>목록으로</Link></div>;
  return <ProblemView key={problem.key} study={study} problem={problem} />;
}

function WeekList({ study }: { study: Study }) {
  const navigate = useNavigate();
  const { week: chosen, who } = useChoice(study);
  const groups = groupByWeek(study, who);
  const week = groups.some(g => g.week === chosen) ? chosen : '';
  const change = (next: { week?: string; who?: string }) => navigate(studyLink({ week, who, ...next }), { replace: true });
  const solved = study.problems.flatMap(p => p.entries).filter(e => !who || e.author === who).length;

  return <div className="as-page fade-in">
    <HubHead title="알고리즘 스터디" lede="SSAFY 16기, 주차별로 푼 문제와 코드" stats={[
      { label: '문제', value: who ? solved : study.problems.length }, { label: '풀이', value: solved },
    ]} />
    <div className="as-filters">
      <div className="as-tabs" role="group" aria-label="주차">
        {['', ...groupByWeek(study).map(g => g.week)].map(w => <button key={w} type="button" className={w === week ? 'on' : ''} aria-pressed={w === week} disabled={!!w && !groups.some(g => g.week === w)} onClick={() => change({ week: w })}>{w ? weekLabel(w) : '전체'}</button>)}
      </div>
      <div className="as-tabs" role="group" aria-label="사람">
        {[{ id: '', displayName: '모두' }, ...study.authors].map(a => <button key={a.id} type="button" className={a.id === who ? 'on' : ''} aria-pressed={a.id === who} onClick={() => change({ who: a.id })}>{a.displayName}</button>)}
      </div>
    </div>
    {groups.filter(g => !week || g.week === week).map(g => <section key={g.week} className="as-week" aria-label={weekLabel(g.week)}>
      <h2>{weekLabel(g.week)} <small>{g.problems.length}문제</small></h2>
      <ul>{g.problems.map(p => <li key={p.key}>
        <Link className="as-title" to={problemPath(p, { week: g.week, who })}><b>{p.title}</b><small>{PLATFORMS[p.platform] || p.platform} {p.problemId}</small></Link>
        <div className="as-people">
          {study.authors.map(a => {
            const entry = p.entries.find(e => e.author === a.id);
            return entry && <Link key={a.id} className={a.id === who ? 'on' : ''} to={problemPath(p, { week: g.week, who: a.id })} aria-label={`${p.title}, ${a.displayName} 코드 보기`}>{a.displayName}</Link>;
          })}
        </div>
      </li>)}</ul>
    </section>)}
    <p className="as-foot">풀이 기준일 {study.generatedAt}</p>
  </div>;
}

function ProblemView({ study, problem }: { study: Study; problem: StudyProblem }) {
  const navigate = useNavigate();
  const { week, who } = useChoice(study);
  const shown = problem.entries.some(e => e.author === who) ? problem.entries.filter(e => e.author === who) : problem.entries;
  const single = shown.length === 1 && problem.entries.length > 1;
  const list = groupByWeek(study).find(g => g.week === week)?.problems || [];
  const at = list.findIndex(p => p.key === problem.key);
  const url = safeUrl(problem.url);
  const pick = (author: string) => navigate(problemPath(problem, { week, who: author }), { replace: true });

  return <div className="as-page fade-in">
    <Link to={studyLink({ week })} className="back-link">← {week ? weekLabel(week) : '알고리즘 스터디'}</Link>
    <header className="as-head">
      <h1>{problem.title}</h1>
      <span>{PLATFORMS[problem.platform] || problem.platform} {problem.problemId}</span>
      {url && <a href={url} target="_blank" rel="noopener noreferrer">문제 보기 ↗</a>}
    </header>
    <div className="as-tabs" role="group" aria-label="사람">
      {problem.entries.length > 1 && <button type="button" className={single ? '' : 'on'} aria-pressed={!single} onClick={() => pick('')}>나란히 보기</button>}
      {problem.entries.map(e => <button key={e.author} type="button" className={shown.length === 1 && shown[0] === e ? 'on' : ''} aria-pressed={shown.length === 1 && shown[0] === e} onClick={() => pick(e.author)}>{e.authorName}</button>)}
    </div>
    <div className={`as-codes n${Math.min(shown.length, 3)}`}>
      {shown.map(e => <Solution key={e.author} entry={e} study={study} />)}
    </div>
    {problem.references?.length > 0 && <details className="as-more">
      <summary>참고 풀이 {problem.references.length}개</summary>
      {problem.references.map(r => <section key={r.refId} className="algo-sol">
        <div className="algo-sol-head"><b>{r.sourceTitle || r.refId}</b><span />{safeUrl(r.url) && <a href={r.url} target="_blank" rel="noopener noreferrer">출처 ↗</a>}</div>
        <CodeBlock code={r.code} />
      </section>)}
    </details>}
    {at >= 0 && list.length > 1 && <nav className="as-move" aria-label="같은 주차 문제">
      {list[at - 1] ? <Link to={problemPath(list[at - 1], { week, who })}>← {list[at - 1].title}</Link> : <span />}
      {list[at + 1] && <Link to={problemPath(list[at + 1], { week, who })}>{list[at + 1].title} →</Link>}
    </nav>}
  </div>;
}

function CodeBlock({ code }: { code: string }) {
  return <pre className="algo-code" tabIndex={0}>{tokenLines(code).map((line, n) => <span key={n}>{line.length ? <CodeTokens tokens={line} /> : ' '}</span>)}</pre>;
}

// 한 사람의 풀이. 다시 풀거나 실패한 코드가 있으면 버튼으로 바꿔 본다. 리뷰는 코드를 먼저 읽도록 접어 둔다
function Solution({ entry, study }: { entry: StudyEntry; study: Study }) {
  const versions = [entry, ...(entry.alts || [])];
  const [version, setVersion] = useState(0);
  const [copied, setCopied] = useState(false);
  const now = versions[version], review = now.review;
  const copy = async () => {
    try { await navigator.clipboard.writeText(now.code); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch { setCopied(false); }
  };
  return <section className="algo-sol" aria-label={`${entry.authorName} 풀이`}>
    <div className="algo-sol-head">
      <b>{entry.authorName}</b><span>{now.lines}줄</span>
      <a href={sourceUrl(now.source)} target="_blank" rel="noopener noreferrer">원본 ↗</a>
      <button type="button" className="as-btn" onClick={copy}>{copied ? '복사됨' : '복사'}</button>
    </div>
    {versions.length > 1 && <div className="as-versions" role="group" aria-label="풀이 고르기">
      {versions.map((v, i) => <button key={v.source} type="button" className={i === version ? 'on' : ''} aria-pressed={i === version} onClick={() => setVersion(i)}>{v.variant === 'failed' ? '실패한 풀이' : i ? `다른 풀이 ${i}` : '대표 풀이'}</button>)}
    </div>}
    <CodeBlock code={now.code} />
    {review?.body && <details key={now.source} className="as-review">
      <summary>리뷰 보기</summary>
      <p className="as-tags">
        {VERDICTS[review.verdict] && <b className={review.verdict}>{VERDICTS[review.verdict]}</b>}
        {review.complexity?.time && <span>시간 {review.complexity.time}</span>}
        {review.complexity?.space && <span>공간 {review.complexity.space}</span>}
        {review.tags?.map(t => <span key={t}>{study.tags.find(x => x.id === t)?.label || t}</span>)}
      </p>
      <div className="notes-markdown"><Markdown remarkPlugins={[remarkGfm]}>{review.body.replace(/^#\s.*\n+/, '')}</Markdown></div>
    </details>}
  </section>;
}
