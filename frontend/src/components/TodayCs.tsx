import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode, RefObject } from 'react';
import { account, onAccountChange } from '../sync';
import { visitorId } from '../track';
import { recordAnswer, useExamProgress } from '../hooks/useExamProgress';
import { dayLabel, factForDay, koreanDay, quizForDay } from '../data/todayCs';
import type { ExamQuestion } from '../types/question';
import Code from './Code';
import QuestionExplanation from './QuestionExplanation';
import './TodayCs.css';

const CIRC = ['①', '②', '③', '④', '⑤'];
const identitySnapshot = () => account() ? `account:${account().id || account().token}` : `visitor:${visitorId()}`;
export default function TodayCs() {
  const [day, setDay] = useState(koreanDay);
  const identity = useSyncExternalStore(onAccountChange, identitySnapshot, () => '');
  useEffect(() => {
    const update = () => setDay(koreanDay());
    const timer = setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, []);
  return <DailyConcept key={`${day}:${identity}`} day={day} identity={identity} />;
}
function DailyConcept({ day, identity }: { day: number; identity: string }) {
  const fact = factForDay(day), panelId = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState<{ questions: ExamQuestion[] | null; error: boolean }>({ questions: null, error: false });
  const [retry, setRetry] = useState(0);
  const key = `today-cs:v1:${day}:${identity}`;
  const [picked, setPicked] = useState<Record<string, number>>(() => {
    try { const saved = JSON.parse(localStorage.getItem(key)); return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}; }
    catch { return {}; }
  });
  const pickedRef = useRef(picked);
  const { save } = useExamProgress('topics');
  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    import('../data/topicBank').then(({ TOPICS }) => {
      const questions = quizForDay(fact, day, TOPICS.questions);
      if (active) setLoaded({ questions, error: false });
    }).catch(() => { if (active) setLoaded({ questions: null, error: true }); });
    return () => { active = false; };
  }, [open, fact, day, retry]);
  const { questions, error } = loaded;
  const answered = questions?.filter(q => Number.isInteger(picked[q.id]) && picked[q.id] >= 0 && picked[q.id] < q.o.length).length || 0;
  const correct = questions?.filter(q => picked[q.id] === q.a).length || 0;
  const complete = questions?.length > 0 && answered === questions.length;
  function answer(q: ExamQuestion, choice: number) {
    if (Number.isInteger(pickedRef.current[q.id]) && pickedRef.current[q.id] >= 0 && pickedRef.current[q.id] < q.o.length) return;
    const next = { ...pickedRef.current, [q.id]: choice }; pickedRef.current = next; setPicked(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Continue even if local storage is unavailable. */ }
    save(previous => ({ ...previous, stats: recordAnswer(previous.stats, q.id, choice === q.a) }));
  }
  return <section className="today-cs today-cs-daily" aria-label="오늘의 CS">
    <div className="today-cs-head"><b>오늘의 CS</b><span>{fact.t}</span></div>
    <p className="today-cs-body">{fact.s}</p>
    <div className="today-cs-check">
      <span className="today-cs-date">{dayLabel(day)}, 한국 시간 00시 갱신</span>
      <button type="button" className="exam-btn sm" ref={trigger} aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
        오늘 배운 내용 확인하기, 5문제
      </button>
    </div>
    {open && <QuizDialog id={panelId} fact={fact} date={dayLabel(day)} onClose={() => setOpen(false)} trigger={trigger}>
      <div className="today-cs-questions" aria-label="오늘 배운 내용 확인하기">
      <p className="today-quiz-note">오늘은 모두가 같은 개념과 문제를 풉니다. 풀이 기록은 주제별 문제집과 오답노트에 반영됩니다.</p>
      {error ? <div role="alert">문제를 불러오지 못했습니다. <button className="exam-btn sm" onClick={() => { setLoaded({ questions: null, error: false }); setRetry(value => value + 1); }}>다시 불러오기</button></div>
        : questions === null ? <p role="status">문제를 불러오는 중…</p> : questions.length === 0 ? <p>이 개념의 확인 문제를 준비 중입니다.</p> : <>
          <p role="status">{complete ? `오늘 학습 완료! ${questions.length}문제 중 ${correct}문제 정답 🎉` : `${answered}/${questions.length}문제 완료`}</p>
          {questions.map((q, n) => {
            const selected = picked[q.id], done = Number.isInteger(selected) && selected >= 0 && selected < q.o.length;
            return <div key={q.id} className="today-quiz-q">
              <div className="today-quiz-qt"><b>{n + 1}</b><span>{q.q}</span></div>
              {q.ctx && <p className="today-cs-context">{q.ctx}</p>}
              {q.code && <Code code={q.code} />}
              <ul>{q.o.map((option, choice) => <li key={choice}>
                <button type="button" disabled={done} className={done ? choice === q.a ? 'right' : choice === selected ? 'wrong' : '' : ''} onClick={() => answer(q, choice)}>
                  <span>{CIRC[choice]}</span>{option}
                </button>
              </li>)}</ul>
              {done && <><p className="today-quiz-ex"><strong>{selected === q.a ? '정답입니다.' : `오답입니다. 정답은 ${CIRC[q.a]}입니다.`}</strong> {q.e}</p><QuestionExplanation q={q} /></>}
            </div>;
          })}
        </>}
    </div></QuizDialog>}
  </section>;
}

type QuizDialogProps = {
  id: string;
  fact: { t: string; s: string };
  date: string;
  children: ReactNode;
  onClose: () => void;
  /** 창을 연 단추. 닫으면 초점을 돌려준다 */
  trigger: RefObject<HTMLButtonElement | null>;
};
function QuizDialog({ id, fact, date, children, onClose, trigger }: QuizDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = trigger.current;
    const body = document.body;
    const overflow = body?.style.overflow;
    dialog?.showModal();
    if (body) body.style.overflow = 'hidden';
    return () => {
      dialog?.close();
      if (body) body.style.overflow = overflow;
      opener?.focus();
    };
  }, [trigger]);
  return <dialog id={id} ref={ref} className="today-cs-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-summary`}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="today-cs-dialog-inner">
      <header className="today-cs-dialog-header">
        <div><span className="today-cs-date">{date} 오늘의 CS</span><h2 id={`${id}-title`}>오늘 배운 내용 확인하기</h2></div>
        <button type="button" className="exam-btn sm" onClick={onClose} aria-label="확인 문제 닫기">✕ 닫기</button>
      </header>
      <h3>{fact.t}</h3><p id={`${id}-summary`} className="today-cs-dialog-summary">{fact.s}</p>
      {children}
    </div>
  </dialog>;
}
