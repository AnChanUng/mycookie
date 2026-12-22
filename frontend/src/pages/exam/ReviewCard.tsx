import { type ReactNode } from 'react';
import AskCookieAboutQuestion from '../../components/AskCookieAboutQuestion';
import QuestionExplanation from '../../components/QuestionExplanation';
import ReportButton from '../../components/ReportButton';
import { MarkButton, ModelAnswer, QuestionBody, QuestionSim, Rich } from './QuestionParts';
import { CIRC, isRight } from './quizHelpers';
import type { ExamAnswer, ExamQuestion, Sections } from './types';

export default function ReviewCard({ studyBank, q, a, extra, sections, marked, onMark }: { studyBank?: string; q: ExamQuestion; a?: ExamAnswer; extra?: ReactNode; sections: Sections; marked?: boolean; onMark?: (id: string) => void }) {
  const ok = isRight(q, a);
  return (
    <div className="exam-rv">
      <div className="h">
        <span className="qnum">{q.id.toUpperCase()}</span>
        <span className="exam-chip sec">{sections[q.sec].name}</span>
        <span className="exam-chip">{q.topic}</span>
        {extra ?? <span className={`exam-chip ${ok ? '' : 'wrong'}`}>{ok ? '정답' : '오답'}</span>}
        {onMark && <MarkButton on={!!marked} onClick={() => onMark(q.id)} />}
      </div>
      <QuestionBody q={q} className="q" />
      {q.kind ? (
        <div className="a">
          {a === undefined
            ? (extra ? null : <span className="w">미답변</span>)
            : <>채점 <b className={ok ? 'r' : 'w'}>{ok ? '맞음' : '틀림'}</b></>}
          <ModelAnswer q={q} />
        </div>
      ) : (
        <div className="a">
          {a === undefined
            ? (extra ? null : <span className="w">미답변</span>)
            : <>내 답 <b className={ok ? 'r' : 'w'}>{CIRC[a]} <Rich text={q.o[a]} /></b></>}
          {(!ok || a === undefined) && <div>정답 <b className="r">{CIRC[q.a]} <Rich text={q.o[q.a]} /></b></div>}
        </div>
      )}
      <div className="ex">{q.e}</div>
      <QuestionSim q={q} />
      <QuestionExplanation q={q} />
      <AskCookieAboutQuestion bank={studyBank} question={q} />
      <ReportButton q={q} />
    </div>
  );
}
