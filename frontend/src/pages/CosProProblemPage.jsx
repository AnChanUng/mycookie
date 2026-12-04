import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { basicSetup } from 'codemirror';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { java } from '@codemirror/lang-java';
import { indentWithTab } from '@codemirror/commands';
import { javaPracticeFile } from '../data/javaPracticeFile';


const problemLink = (set, problem) => `?set=${set + 1}&problem=${problem + 1}`;

export default function Practice({ problem, setIndex, problemIndex, problemCount }) {
  const storageKey = `cos-pro-java:${setIndex}:${problemIndex}`;
  const editor = useRef(null);
  const [downloaded, setDownloaded] = useState(false);
  const host = useRef(null);
  useEffect(() => {
    let source = problem.starter;
    try { source = localStorage.getItem(storageKey) ?? problem.starter; } catch { /* storage unavailable */ }
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: source,
        extensions: [
          basicSetup,
          java(),
          keymap.of([indentWithTab]),
          EditorView.contentAttributes.of({ 'aria-label': 'Java 소스 코드', spellcheck: 'false' }),
          EditorView.updateListener.of(update => {
            if (update.docChanged) {
              try { localStorage.setItem(storageKey, update.state.doc.toString()); } catch { /* storage unavailable */ }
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

  function download() {
    const source = editor.current.state.doc.toString();
    const blob = new Blob([javaPracticeFile(problem, source)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Main.java';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
  }

  function reset() {
    const { current: view } = editor;
    const { doc } = view.state;
    if (doc.toString() === problem.starter || !window.confirm('작성한 코드를 시작 코드로 되돌릴까요?')) return;
    view.dispatch({ changes: { from: 0, to: doc.length, insert: problem.starter } });
    view.focus();
  }

  return (
    <div className="career-prep career-prep--ide fade-in">
      <div className="career-prep-ide-top">
        <Link to={{ search: '' }} className="back-link">← COS Pro 문제 목록</Link>
        <nav aria-label="문제 이동">
          {problemIndex > 0 && <Link to={problemLink(setIndex, problemIndex - 1)}>← 이전 문제</Link>}
          {problemIndex + 1 < problemCount && <Link to={problemLink(setIndex, problemIndex + 1)}>다음 문제 →</Link>}
        </nav>
      </div>
      <h1>{problem.title}</h1>
      <p className="career-prep-intro">모의 {setIndex + 1}회 · {problemIndex + 1}/{problemCount} · {problem.type}</p>
      <div className="career-prep-workspace">
        <section className="career-prep-statement" aria-label="문제 설명">
          <h2>문제 설명</h2>
          <p>{problem.prompt}</p>
          {problem.type === '빈칸 채우기' && <p>코드의 <code>____</code>를 알맞은 표현식으로 채우세요.</p>}
          <h3>제한 조건</h3>
          <p>{problem.limits}</p>
          <h3>입출력 예시</h3>
          <pre><code>{problem.samples.map(([args, result]) =>
            `solution(${args.map(arg => JSON.stringify(arg)).join(', ')}) → ${JSON.stringify(result)}`
          ).join('\n')}</code></pre>
          <details className="career-prep-answer">
            <summary>풀이와 정답 코드 보기</summary>
            <p>{problem.explanation}</p>
            <pre><code>{problem.solution}</code></pre>
          </details>
        </section>
        <section className="career-prep-editor" aria-label="Java 코드 작성">
          <div className="career-prep-editor-bar">
            <h2>Solution.java</h2>
            <button type="button" onClick={reset}>시작 코드 복원</button>
          </div>
          <div className="career-prep-editor-host" ref={host} />
          <div className="career-prep-run">
            <button type="button" onClick={download}>예시 실행 파일 받기</button>
            <p>Java 17 이상에서 <code>javac -encoding UTF-8 Main.java</code>, <code>java Main</code>을 차례로 실행하세요.</p>
            {downloaded && <p role="status">현재 코드와 예시 테스트를 Main.java에 담았어요.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
