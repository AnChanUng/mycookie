import { lazy, Suspense } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { privatePath } from '../privatePath';
import { COS_PRO_SETS } from '../data/cosProPractice';

const Practice = lazy(() => import('./CosProProblemPage'));

const references = [
  ['YBM 공개 샘플', 'https://www.ybmit.com/cos_pro/cos_pro_r_test.jsp'],
  ['프로그래머스 Java 모의고사', 'https://school.programmers.co.kr/learn/courses/11132'],
  ['구름EDU Java 문제', 'https://edu.goorm.io/lecture/17301/cos-pro-1'],
];
const total = COS_PRO_SETS.reduce((count, set) => count + set.problems.length, 0);
const problemLink = (set, problem) => `?set=${set + 1}&problem=${problem + 1}`;

export default function CosProPracticePage() {
  const [params] = useSearchParams();
  const setIndex = Number(params.get('set')) - 1;
  const problemIndex = Number(params.get('problem')) - 1;
  const set = COS_PRO_SETS[setIndex];
  const problem = set?.problems[problemIndex];
  if (problem) {
    return <Suspense fallback={<p role="status">코딩 화면을 불러오는 중…</p>}><Practice key={`${setIndex}-${problemIndex}`} problem={problem}
      setTitle={set.title} problems={set.problems} setIndex={setIndex} problemIndex={problemIndex} problemCount={set.problems.length} /></Suspense>;
  }

  return (
    <div className="career-prep fade-in">
      <Link to={privatePath('woorifis')} className="back-link">← 우리FIS</Link>
      <h1>COS Pro 1급</h1>
      <p className="career-prep-intro">Java 연습 문제 {total}개, 모의 2회</p>
      <p className="career-prep-note">
        회차마다 <strong>90분</strong>을 기준으로 함수 작성 3문제와 부분 완성형 7문제를 풀어보세요.
        문제는 공개 샘플의 유형을 참고해 새로 만들었어요.
      </p>
      {COS_PRO_SETS.map((exam, examIndex) => (
        <section key={exam.title} className="career-prep-set" aria-label={exam.title}>
          <h2>{exam.title}</h2>
          <ol className="career-prep-problems">
            {exam.problems.map((item, index) => (
              <li key={item.title}>
                <Link className="career-prep-problem-link" to={problemLink(examIndex, index)}>
                  <span className="career-prep-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <strong>{item.title}</strong>
                  <span className="career-prep-type">{item.type}, {item.topic}</span>
                  <span className="career-prep-arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <nav className="career-prep-references" aria-label="참고 문제">
        {references.map(([title, url]) => <a href={url} key={url} target="_blank" rel="noreferrer">{title} ↗</a>)}
      </nav>
    </div>
  );
}
