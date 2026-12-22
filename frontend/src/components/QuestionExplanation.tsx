import { explanationFor } from '../data/explanationLookup';
import { useEffect, useState } from 'react';
import { detailFor, loadMoreDetails, moreDetailsLoaded } from '../data/questionDetails';
import type { ExamQuestion, QuestionDetail } from '../types/question';
import Code from './Code';

const CIRC = ['①', '②', '③', '④', '⑤'];

export default function QuestionExplanation({ q }: { q: ExamQuestion }) {
  // 기업별 문제집 해설은 처음 펼칠 때 불러온다. 다 오면 다시 그려 보기별 이유를 보여 준다
  const [, setLoaded] = useState(moreDetailsLoaded());
  // 그리는 사이에 다른 문항이 먼저 다 불러왔어도 여기서 한 번 더 그리도록 늘 기다린다(이미 불러왔으면 바로 끝난다)
  useEffect(() => {
    let alive = true;
    loadMoreDetails().then(() => alive && setLoaded(true)).catch(() => {});
    return () => { alive = false; };
  }, []);
  const story: string | undefined = explanationFor(q);
  const rich = detailFor(q);
  if (rich) return <DetailedExplanation q={q} detail={rich} story={story} />;
  if (!story) return null;
  return <section className="exam-explanation" aria-label="문항별 상세 해설">
    <h4>풀이 과정, 헷갈리기 쉬운 점</h4>
    {story.split('\n\n').map((paragraph, i) => <p key={i}>{paragraph}</p>)}
  </section>;
}

// 풍부한 해설: 기존 풀이 과정(있으면), 다른 보기가 틀린 이유, 고친 코드, 더 알아 둘 점을 나눠 보여 준다(길이보다 종류로 풍부하게)
function DetailedExplanation({ q, detail, story }: { q: ExamQuestion; detail: QuestionDetail; story?: string }) {
  const wrong = Object.entries(detail.wrong || {}).sort(([a], [b]) => Number(a) - Number(b));
  return <section className="exam-explanation" aria-label="문항별 상세 해설">
    {story && <>
      <h4>풀이 과정</h4>
      {story.split('\n\n').map((paragraph, i) => <p key={i}>{paragraph}</p>)}
    </>}
    {wrong.length > 0 && <>
      <h4>다른 보기가 틀린 이유</h4>
      <ul className="exam-explanation-list">
        {wrong.map(([i, text]) => <li key={i}><b>{CIRC[i as unknown as number]} {q.o[i as unknown as number]}</b><span>{text}</span></li>)}
      </ul>
    </>}
    {detail.fix && <>
      <h4>이렇게 고쳐요</h4>
      <Code code={detail.fix} />
    </>}
    {detail.tips?.length > 0 && <>
      <h4>더 알아 둘 점</h4>
      <ul className="exam-explanation-list">
        {detail.tips.map((tip, i) => <li key={i}><span>{tip}</span></li>)}
      </ul>
    </>}
  </section>;
}
