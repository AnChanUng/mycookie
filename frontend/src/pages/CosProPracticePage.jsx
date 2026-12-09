import { lazy, Suspense, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { privatePath } from '../privatePath';
import { COS_PRO_SETS } from '../data/cosProPractice';
import {
  cosCompletionKey, cosProblemLink, needsCosRetry, readCosCompletion, readCosResult, saveCosCompletion,
} from '../data/cosProProgress';

const Practice = lazy(() => import('./CosProProblemPage'));

const references = [
  ['프로그래머스 Java 모의고사', 'https://school.programmers.co.kr/learn/courses/11132'],
  ['구름EDU Java 문제', 'https://edu.goorm.io/lecture/17301/cos-pro-1'],
];
const total = COS_PRO_SETS.reduce((count, set) => count + set.problems.length, 0);
// 풀이 기록은 회차 위치로 저장돼 배열 순서를 바꿀 수 없다. 화면에서는 모의고사를 먼저 모아 보여 준다
const isMock = set => set.title.startsWith('모의');
const mockCount = COS_PRO_SETS.filter(isMock).length;
const DISPLAY_ORDER = COS_PRO_SETS.map((_, index) => index)
  .sort((a, b) => Number(isMock(COS_PRO_SETS[b])) - Number(isMock(COS_PRO_SETS[a])) || a - b);
function reviewProblems() {
  return COS_PRO_SETS.flatMap((exam, setIndex) =>
    exam.problems.flatMap((_, problemIndex) =>
      needsCosRetry(readCosResult(setIndex, problemIndex)) ? [{ setIndex, problemIndex }] : []
    )
  );
}

export default function CosProPracticePage() {
  const [params] = useSearchParams();
  const [completion, setCompletion] = useState({});
  const isComplete = (set, problem, result) =>
    completion[cosCompletionKey(set, problem)] ?? readCosCompletion(set, problem, result);
  const toggleComplete = (set, problem, checked) => {
    saveCosCompletion(set, problem, checked);
    setCompletion(previous => ({ ...previous, [cosCompletionKey(set, problem)]: checked }));
  };
  const retry = params.get('retry') === '1';
  const setIndex = Number(params.get('set')) - 1;
  const problemIndex = Number(params.get('problem')) - 1;
  const set = COS_PRO_SETS[setIndex];
  const problem = set?.problems[problemIndex];
  if (problem) {
    const retryProblems = retry ? reviewProblems() : undefined;
    return <Suspense fallback={<p role="status">코딩 화면을 불러오는 중…</p>}><Practice key={`${setIndex}-${problemIndex}`} problem={problem}
      setTitle={set.title} problems={set.problems} setIndex={setIndex} problemIndex={problemIndex}
      retryProblems={retryProblems} isComplete={isComplete} toggleComplete={toggleComplete} /></Suspense>;
  }

  const wrong = reviewProblems();

  return (
    <div className="career-prep fade-in">
      <Link to={privatePath('woorifis')} className="back-link">← 우리FIS</Link>
      <h1>COS Pro 1급</h1>
      <p className="career-prep-intro">Java 연습 문제 {total}개 · 모의 {mockCount}회와 추가 연습</p>
      <p className="career-prep-note">
        모의고사는 회차마다 <strong>90분</strong>을 기준으로 함수 작성 3문제와 부분 완성형 7문제를 풀어보세요.
        추가 연습에서는 주어진 코드를 읽는 3문제와 직접 구현하는 2문제를 풀 수 있어요.
      </p>
      <p className="career-prep-note">
        <a href="https://www.ybmit.com/cos_pro/cos_pro_r_test.jsp" target="_blank" rel="noreferrer">YBM 공식 1급 Java 샘플 받기 ↗</a>
        {' '}공식 페이지의 1급 Java에서 문제 PDF와 기본·정답 코드를 받을 수 있어요.
      </p>
      <nav className="career-prep-review" aria-label="문제 목록 보기">
        <Link to={{ search: '' }} aria-current={retry ? undefined : 'page'}>전체 문제 {total}</Link>
        <Link to="?retry=1" aria-current={retry ? 'page' : undefined}>오답만 다시 풀기 {wrong.length}</Link>
      </nav>
      {retry && wrong.length === 0 && <p className="career-prep-note">다시 풀 오답이 없어요. 채점에서 실패한 문제가 여기에 표시됩니다.</p>}
      {DISPLAY_ORDER.map(examIndex => {
        const exam = COS_PRO_SETS[examIndex];
        const indexes = retry
          ? wrong.filter(item => item.setIndex === examIndex).map(item => item.problemIndex)
          : exam.problems.map((_, index) => index);
        const done = indexes.filter(index => isComplete(examIndex, index)).length;
        return indexes.length > 0 && (
          <section key={exam.title} className="career-prep-set" aria-label={exam.title}>
            <h2>{exam.title} <small className="career-prep-completion-count">완료 {done}/{indexes.length}</small></h2>
            <ol className="career-prep-problems">
              {indexes.map(index => {
                const item = exam.problems[index];
                return (
                  <li key={item.title} className="career-prep-problem-row">
                    <Link className="career-prep-problem-link" to={cosProblemLink(examIndex, index, retry)}>
                      <span className="career-prep-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      <strong>{item.title}</strong>
                      <span className="career-prep-type">{item.type}, {item.topic}</span>
                      <span className="career-prep-arrow" aria-hidden="true">→</span>
                    </Link>
                    <label className="cos-completion-check">
                      <input type="checkbox" aria-label={`${item.title} 풀이 완료`} checked={isComplete(examIndex, index)}
                        onChange={event => toggleComplete(examIndex, index, event.target.checked)} />
                      풀이 완료
                    </label>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      <nav className="career-prep-references" aria-label="참고 문제">
        {references.map(([title, url]) => <a href={url} key={url} target="_blank" rel="noreferrer">{title} ↗</a>)}
      </nav>
    </div>
  );
}
