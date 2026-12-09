import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { basicSetup } from 'codemirror';
import { Compartment, EditorState } from '@codemirror/state';
import { Decoration, EditorView, MatchDecorator, ViewPlugin, keymap } from '@codemirror/view';
import { java } from '@codemirror/lang-java';
import { indentWithTab } from '@codemirror/commands';
import { javaPracticeFile } from '../data/javaPracticeFile';
import { parseJavaOutput } from '../data/javaRunOutput';
import { COS_PRO_SETS, COS_SET_ORDER } from '../data/cosProPractice';
import { cosProblemLink, readCosResult, saveCosResult } from '../data/cosProProgress';
import './CosProIde.css';

// 시험 화면처럼 문제 설명, 코드 편집기, 실행 결과를 한 화면에 둔다.
// Java는 브라우저에서 바로 돌릴 수 없어서 지금은 Main.java를 받아 로컬 JDK로 실행하고, 출력을 붙여 넣어 채점한다.
const EXAM_MINUTES = 90;
const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* storage unavailable */ } },
};
const codeKey = (set, problem) => `cos-pro-java:${set}:${problem}`;
const timerKey = set => `cos-pro-java:timer:${set}`;
const themeKey = 'cos-pro-java:theme';
const ideTheme = EditorView.theme({}, { dark: true });
const literal = value => JSON.stringify(value);

const blankMatcher = new MatchDecorator({
  regexp: /\b____\b/g,
  decoration: Decoration.mark({ class: 'cos-ide-blank' }),
});
const highlightBlanks = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = blankMatcher.createDeco(view); }
  update(update) { this.decorations = blankMatcher.updateDeco(update, this.decorations); }
}, { decorations: plugin => plugin.decorations });


function useExamTimer(setIndex) {
  const [startedAt, setStartedAt] = useState(() => {
    const saved = Number(storage.get(timerKey(setIndex)));
    if (saved > 0) return saved;
    const now = Date.now();
    storage.set(timerKey(setIndex), String(now));
    return now;
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, EXAM_MINUTES * 60 - Math.floor((now - startedAt) / 1000));
  function restart() {
    if (!window.confirm(`남은 시간을 ${EXAM_MINUTES}분으로 다시 시작할까요?`)) return;
    const next = Date.now();
    storage.set(timerKey(setIndex), String(next));
    setStartedAt(next);
    setNow(next);
  }
  return { left, restart };
}

function Timer({ setIndex }) {
  const { left, restart } = useExamTimer(setIndex);
  const minutes = String(Math.floor(left / 60)).padStart(2, '0');
  const seconds = String(left % 60).padStart(2, '0');
  const state = left === 0 ? ' is-over' : left <= 600 ? ' is-low' : '';
  return (
    <div className={`cos-ide-timer${state}`}>
      <span>{left === 0 ? '시간 종료' : '남은 시간'}</span>
      <time aria-live={left <= 600 && left % 60 === 0 ? 'polite' : 'off'}>{minutes}:{seconds}</time>
      <button type="button" onClick={restart} aria-label="남은 시간 다시 시작">↺</button>
    </div>
  );
}

const STATUS_TEXT = {
  passed: '모든 테스트를 통과했어요.',
  failed: '통과하지 못한 테스트가 있어요.',
  compile: '컴파일 오류가 났어요. 오류 줄을 확인하세요.',
  runtime: '실행 중 예외가 났어요.',
  partial: '일부 테스트 결과만 읽었어요. 출력 전체를 붙여 넣었는지 확인하세요.',
  empty: '',
};

function ProblemDrawer({ setIndex, problemIndex, retry, candidates, result, isComplete }) {
  const [opened, setOpened] = useState(false);
  const dialog = useRef(null);
  return <>
    <button type="button" className="cos-ide-menu" aria-haspopup="dialog" onClick={() => { setOpened(true); dialog.current.showModal(); }}>
      <span aria-hidden="true">☰</span> 회차별 문제
    </button>
    <dialog ref={dialog} className="cos-ide-drawer" aria-labelledby="cos-drawer-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current.close(); }}>
      <div className="cos-ide-drawer-content">
        <header>
          <h2 id="cos-drawer-title">{retry ? '오답 다시 풀기' : '우리FIS · COS Pro Java'}</h2>
          <button type="button" onClick={() => dialog.current.close()} aria-label="문제 메뉴 닫기">×</button>
        </header>
        <nav aria-label="회차별 문제 목록">
          {opened && COS_SET_ORDER.map(row => {
            const set = COS_PRO_SETS[row];
            const entries = set.problems.map((item, index) => ({ item, index })).filter(({ index }) =>
              !retry || (row === setIndex && index === problemIndex) ||
              candidates.some(candidate => candidate.setIndex === row && candidate.problemIndex === index));
            if (!entries.length) return null;
            return <details key={set.title} open={row === setIndex}>
              <summary>{set.title}<span>{entries.length}문제</span></summary>
              <ol>
                {entries.map(({ item, index }) => {
                  const current = row === setIndex && index === problemIndex;
                  const verdict = current ? result : readCosResult(row, index);
                  const done = isComplete(row, index, verdict);
                  const status = done ? '✓ 풀이 완료' : verdict?.status === 'passed' ? '통과'
                    : verdict ? '다시 풀기' : storage.get(codeKey(row, index)) ? '풀이 중' : '';
                  return <li key={item.title}>
                    <Link to={cosProblemLink(row, index, retry)} aria-current={current ? 'page' : undefined}
                      onClick={() => dialog.current.close()}>
                      <span className="cos-drawer-number">{String(index + 1).padStart(2, '0')}</span>
                      <strong>{item.title}</strong>
                      {status && <span className="cos-drawer-status" data-passed={done}>{status}</span>}
                    </Link>
                  </li>;
                })}
              </ol>
            </details>;
          })}
        </nav>
      </div>
    </dialog>
  </>;
}

export default function Practice({ problem, setTitle, problems, setIndex, problemIndex, retryProblems, isComplete, toggleComplete }) {
  const storageKey = codeKey(setIndex, problemIndex);
  const editor = useRef(null);
  const theme = useRef(new Compartment());
  const [dark, setDark] = useState(() => storage.get(themeKey) === 'dark');
  const host = useRef(null);
  const [tab, setTab] = useState('run');
  const [output, setOutput] = useState('');
  const [result, setResult] = useState(() => readCosResult(setIndex, problemIndex));
  const [downloaded, setDownloaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const caseCount = problem.samples.length;

  useEffect(() => {
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: storage.get(storageKey) ?? problem.starter,
        extensions: [
          basicSetup,
          java(),
          highlightBlanks,
          theme.current.of(storage.get(themeKey) === 'dark' ? ideTheme : []),
          keymap.of([indentWithTab]),
          EditorView.contentAttributes.of({ 'aria-label': 'Java 소스 코드', spellcheck: 'false' }),
          EditorView.updateListener.of(update => {
            if (update.docChanged) {
              storage.set(storageKey, update.state.doc.toString());
              setSaved(false);
            }
          }),
        ],
      }),
    });
    editor.current = view;
    return () => {
      editor.current = null;
      view.destroy();
    };
  }, [problem.starter, storageKey]);

  function run() {
    const source = editor.current.state.doc.toString();
    const blob = new Blob([javaPracticeFile(problem, source)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Main.java';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
    setTab('run');
  }

  function grade() {
    const next = parseJavaOutput(output, caseCount);
    setResult(next);
    saveCosResult(setIndex, problemIndex, next);
    setTab('submission');
  }

  function reset() {
    const { current: view } = editor;
    const { doc } = view.state;
    if (doc.toString() === problem.starter || !window.confirm('작성한 코드를 초기 코드로 되돌릴까요?')) return;
    view.dispatch({ changes: { from: 0, to: doc.length, insert: problem.starter } });
    view.focus();
  }

  const passedCount = result?.cases?.filter(item => item.passed).length ?? 0;

  const retry = Boolean(retryProblems);
  // 이전·다음은 목록과 같은 회차 순서(COS_SET_ORDER)를 따른다
  const candidates = retryProblems ?? COS_SET_ORDER.flatMap(row =>
    COS_PRO_SETS[row].problems.map((_, index) => ({ setIndex: row, problemIndex: index })));
  const rank = row => COS_SET_ORDER.indexOf(row);
  const compareToCurrent = item => rank(item.setIndex) - rank(setIndex) || item.problemIndex - problemIndex;
  const previous = candidates.findLast(item => compareToCurrent(item) < 0);
  const next = candidates.find(item => compareToCurrent(item) > 0);
  const visibleProblems = problems.flatMap((item, index) =>
    !retry || index === problemIndex || candidates.some(candidate => candidate.setIndex === setIndex && candidate.problemIndex === index)
      ? [{ item, index }]
      : []
  );

  return (
    <div className="cos-ide fade-in" data-theme={dark ? "dark" : "light"}>
      <header className="cos-ide-top">
        <ProblemDrawer {...{ setIndex, problemIndex, retry, candidates, result, isComplete }} />
        <Link to={{ search: retry ? '?retry=1' : '' }} className="cos-ide-back">{retry ? '← 오답 목록' : '← 문제 목록'}</Link>
        <strong className="cos-ide-set">{setTitle}{retry && ' · 오답 다시 풀기'}</strong>
        <nav className="cos-ide-numbers" aria-label="문제 번호">
          {visibleProblems.map(({ item, index }) => {
            const done = isComplete(setIndex, index, index === problemIndex ? result : undefined);
            return (
              <Link key={item.title} to={cosProblemLink(setIndex, index, retry)} title={item.title}
                className={`${index === problemIndex ? 'is-current' : ''}${done ? ' is-passed' : ''}`}
                aria-current={index === problemIndex ? 'page' : undefined}>
                <span>{index + 1}{done && <span className="cos-ide-done-mark" aria-hidden="true">✓</span>}</span>
                <span className="sr-only">{done ? '번, 풀이 완료' : '번'}</span>
              </Link>
            );
          })}
        </nav>
        <label className="cos-completion-check cos-ide-completion">
          <input type="checkbox" checked={isComplete(setIndex, problemIndex, result)}
            onChange={event => toggleComplete(setIndex, problemIndex, event.target.checked)} />
          풀이 완료
        </label>
        <button type="button" className="cos-ide-menu" aria-pressed={dark} onClick={() => {
          const nextDark = !dark;
          storage.set(themeKey, nextDark ? 'dark' : 'light');
          editor.current?.dispatch({ effects: theme.current.reconfigure(nextDark ? ideTheme : []) });
          setDark(nextDark);
        }}>다크 모드</button>
        {!retry && COS_PRO_SETS[setIndex].problems.length === 10 && <Timer setIndex={setIndex} />}
      </header>

      <div className="cos-ide-body">
        <section className="cos-ide-pane cos-ide-problem" aria-labelledby="cos-ide-title">
          <div className="cos-ide-pane-bar">
            <h2>문제 {problemIndex + 1}</h2>
            <span>{problem.type}, {problem.topic}</span>
          </div>
          <div className="cos-ide-problem-body">
            <h1 id="cos-ide-title">{problem.title}</h1>
            <h3>문제 설명</h3>
            <p>{problem.prompt}</p>
            {problem.type === '빈칸 채우기' && <p>코드의 <code>____</code>를 알맞은 표현식으로 채우세요.</p>}
            <h3>제한 사항</h3>
            <p>{problem.limits}</p>
            <h3>입출력 예</h3>
            <div className="cos-ide-table-wrap">
              <table className="cos-ide-table">
                <thead><tr><th scope="col">입력</th><th scope="col">return</th></tr></thead>
                <tbody>
                  {problem.samples.map(([args, expected], index) => (
                    <tr key={index}><td><code>{args.map(literal).join(', ')}</code></td><td><code>{literal(expected)}</code></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="cos-ide-answer">
              <summary>풀이와 정답 코드 보기</summary>
              <p>{problem.explanation}</p>
              <pre><code>{problem.solution}</code></pre>
            </details>
          </div>
          <nav className="cos-ide-step" aria-label="이전 다음 문제">
            {previous ? <Link to={cosProblemLink(previous.setIndex, previous.problemIndex, retry)}>{retry ? '← 이전 오답' : '← 이전 문제'}</Link> : <span />}
            <span>{problemIndex + 1} / {problems.length}</span>
            {next && <Link to={cosProblemLink(next.setIndex, next.problemIndex, retry)}>{retry ? '다음 오답 →' : '다음 문제 →'}</Link>}
          </nav>
        </section>

        <div className="cos-ide-work">
          <section className="cos-ide-pane cos-ide-editor" aria-label="코드 작성">
            <div className="cos-ide-pane-bar">
              <label className="cos-ide-lang">
                <span className="sr-only">언어</span>
                <select value="java" onChange={() => {}} title="이 문제집은 Java로 풀어요">
                  <option value="java">Java 17</option>
                </select>
              </label>
              <span className="cos-ide-file">Solution.java</span>
              <button type="button" onClick={reset}>초기화</button>
              <button type="button" onClick={() => {
                storage.set(storageKey, editor.current.state.doc.toString());
                setSaved(true);
              }}>{saved ? '저장됨' : '저장'}</button>
              <button type="button" onClick={run}>Main.java 받기</button>
            </div>
            <div className="cos-ide-editor-host" ref={host} />
            <details className="cos-ide-harness">
              <summary>읽기 전용 · Java 실행 코드</summary>
              <pre><code>{javaPracticeFile(problem, '').trimStart()}</code></pre>
            </details>
          </section>

          <section className="cos-ide-pane cos-ide-console" aria-label="실행 결과와 채점">
            <div className="cos-ide-pane-bar">
              <div className="cos-ide-tabs" role="tablist" aria-label="결과 패널">
                <button type="button" role="tab" id="cos-tab-run" aria-controls="cos-panel-run"
                  aria-selected={tab === 'run'} onClick={() => setTab('run')}>실행 결과</button>
                <button type="button" role="tab" id="cos-tab-submission" aria-controls="cos-panel-submission"
                  aria-selected={tab === 'submission'} onClick={() => setTab('submission')}>제출 결과</button>
                <button type="button" role="tab" id="cos-tab-cases" aria-controls="cos-panel-cases"
                  aria-selected={tab === 'cases'} onClick={() => setTab('cases')}>
                  테스트 케이스{result && result.status !== 'empty' ? ` ${passedCount}/${caseCount}` : ''}
                </button>
              </div>
              <div className="cos-ide-actions">
                <button type="button" className="is-primary" onClick={grade} disabled={!output.trim()}>출력 채점</button>
              </div>
            </div>

            <div className="cos-ide-console-body" role="tabpanel" id="cos-panel-run" aria-labelledby="cos-tab-run" hidden={tab !== 'run'}>
              <ol className="cos-ide-steps">
                <li>Main.java 받기를 누르면 지금 코드와 테스트가 담긴 <code>Main.java</code>를 받아요.{downloaded && <strong role="status"> 받았어요.</strong>}</li>
                <li>Java 17 이상에서 <code>javac -encoding UTF-8 Main.java</code> 다음 <code>java Main</code>을 실행해요.</li>
                <li>나온 출력을 아래에 붙여 넣고 출력 채점을 눌러요.</li>
              </ol>
              <label className="sr-only" htmlFor="cos-ide-output">실행 출력</label>
              <textarea id="cos-ide-output" className="cos-ide-output" value={output} spellCheck="false"
                onChange={event => setOutput(event.target.value)} placeholder={'Case 1: PASS\nCase 2: FAIL\n  Expected: ...\n  Actual:   ...'} />
            </div>

            <div className="cos-ide-console-body" role="tabpanel" id="cos-panel-submission"
              aria-labelledby="cos-tab-submission" hidden={tab !== 'submission'}>
              <p role="status">{result ? STATUS_TEXT[result.status] || '읽을 수 있는 출력이 없어요.' : '아직 제출한 출력이 없어요.'}</p>
              {result?.cases?.length > 0 && <p>{passedCount} / {caseCount} 통과 <button type="button" onClick={() => setTab('cases')}>테스트별 결과</button></p>}
              {result?.message && <pre className="cos-ide-error"><code>{result.message}</code></pre>}
            </div>

            <div className="cos-ide-console-body" role="tabpanel" id="cos-panel-cases" aria-labelledby="cos-tab-cases" hidden={tab !== 'cases'}>
              {result && STATUS_TEXT[result.status] && (
                <p className={`cos-ide-verdict is-${result.status}`} role="status">{STATUS_TEXT[result.status]}</p>
              )}
              <ul className="cos-ide-cases">
                {problem.samples.map(([args, expected], index) => {
                  const item = result?.cases?.[index];
                  const state = item?.passed == null ? 'wait' : item.passed ? 'pass' : 'fail';
                  return (
                    <li key={index} className={`is-${state}`}>
                      <strong>테스트 {index + 1}</strong>
                      <span className="cos-ide-badge">{state === 'pass' ? '통과' : state === 'fail' ? '실패' : '대기'}</span>
                      <dl>
                        <dt>입력</dt><dd><code>{args.map(literal).join(', ')}</code></dd>
                        <dt>기댓값</dt><dd><code>{literal(expected)}</code></dd>
                        {state === 'fail' && item.actual && <><dt>실행값</dt><dd><code>{item.actual}</code></dd></>}
                      </dl>
                    </li>
                  );
                })}
              </ul>
              {(result?.status === 'compile' || result?.status === 'runtime') && result.message && (
                <pre className="cos-ide-error"><code>{result.message}</code></pre>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
