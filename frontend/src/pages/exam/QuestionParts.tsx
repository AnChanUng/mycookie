import { type ReactNode } from 'react';
import Code from '../../components/Code';
import Simulator from '../../components/Simulator';
import { simFor } from '../../questionSim';
import type { ExamQuestion } from './types';

// 인적성 어휘 문제처럼 "밑줄 친 말"을 묻는 문항은 본문에 <u>…</u>로 표시해 둔다. 그 부분만 밑줄로 그린다
export const Rich = ({ text }: { text?: string }): ReactNode => {
  if (!text || !text.includes('<u>')) return text ?? null;
  return text.split(/<u>(.*?)<\/u>/g).map((part, i) => (i % 2 ? <u key={i}>{part}</u> : part));
};

// 한 회사 화면에 복기 기반 문제와 예상문제가 함께 있으면 시작 카드마다 어느 쪽인지 표시한다
const KINDS: Record<string, string> = {
  recall: '복기문제',
  predicted: '예상문제',
  mixed: '복기 + 예상 혼합',
};
export const Kind = ({ kind }: { kind?: string | null }) => (KINDS[kind] ? <span className={`exam-kind ${kind}`}>{KINDS[kind]}</span> : null);

export function StatTile({ k, v, of, unit }: { k: string; v: number; of?: number; unit?: string }) {
  return (
    <div className="exam-stat">
      <div className="k">{k}</div>
      <div className="v">{v}<small>{of !== undefined ? ` / ${of}` : unit}</small></div>
    </div>
  );
}

// 스케줄링 · 페이지 교체 · 디스크 문제 가운데 숫자를 옮겨 둔 것은 해설을 그림으로도 보여 준다
export function QuestionSim({ q }: { q: ExamQuestion }) {
  const sim = simFor(q);
  return sim ? <Simulator sim={sim} /> : null;
}

export function QuestionBody({ q, className = 'exam-qtext' }: { q: ExamQuestion; className?: string }) {
  return (
    <>
      {q.ctx && <div className="exam-ctx"><Rich text={q.ctx} /></div>}
      {q.code && <Code code={q.code} />}
      <p className={className}><Rich text={q.q} /></p>
    </>
  );
}

export function ModelAnswer({ q }: { q: ExamQuestion }) {
  return (
    <div className="exam-model">
      <div className="lab">모범답안</div>
      <div className="ans">{q.ans}</div>
      {q.pts && (
        <>
          <div className="lab">채점 포인트</div>
          <ul>{q.pts.map(p => <li key={p}>{p}</li>)}</ul>
        </>
      )}
    </div>
  );
}

export function MarkButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`exam-mark ${on ? 'on' : ''}`} onClick={onClick} title={on ? '북마크 해제' : '북마크 (나중에 다시 보기)'} aria-pressed={on}>
      {on ? '★' : '☆'}<span>{on ? '북마크됨' : '북마크'}</span>
    </button>
  );
}
