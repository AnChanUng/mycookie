import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AskCookieAboutQuestion from '../../components/AskCookieAboutQuestion';
import QuestionExplanation from '../../components/QuestionExplanation';
import SimilarQuestion from '../../components/SimilarQuestion';
import { MarkButton, ModelAnswer, QuestionBody, QuestionSim, Rich } from './QuestionParts';
import { CIRC, isRight, normAns } from './quizHelpers';
import type { Answers, ExamAnswer, ExamQuestion, Marks, QuizInfo, QuizState, Sections, Stats } from './types';

type Props = {
  studyBank: string; byId: Record<string, ExamQuestion>; stats: Stats; mode: string; sec?: string; title: string; ids: string[];
  sections: Sections; onPractice: (id: string, correct: boolean) => void;
  onFinish: (quiz: QuizInfo, answers: Answers, aborted: boolean) => void;
  resume?: Partial<QuizState>; onSave: (state: QuizState) => void; header: (title: string) => ReactNode;
  marks?: Marks; onMark: (id: string) => void;
};

export default function Quiz({ studyBank, byId, stats, mode, sec, title, ids, sections, onPractice, onFinish: finishQuiz, resume, onSave, header, marks, onMark }: Props) {
  const isExam = mode === 'exam' || mode === 'set'; // 제출 시 통계를 한꺼번에 기록한다
  // 저장해 둔 문제와 답변에서 이어 간다.
  const [idx, setIdx] = useState(resume?.idx || 0);
  const [answers, setAnswers] = useState<Answers>(resume?.answers || {});
  const [revealed, setRevealed] = useState<Record<string, boolean>>(resume?.revealed || {});
  const [texts, setTexts] = useState<Record<string, string>>(resume?.texts || {}); // 단답형·서술형에 적은 답
  const [peeked, setPeeked] = useState<Record<string, boolean>>(resume?.peeked || {}); // 모범답안을 펼쳐 자가채점을 기다리는 문제
  const quiz = { mode, sec, ids };

  // 답을 고르거나 문제를 넘길 때, 화면을 떠날 때마다 진행 상태를 저장한다. 끝낸 뒤에는 다시 저장하지 않는다
  const finished = useRef(false);
  const saveRef = useRef(() => {});
  useLayoutEffect(() => { saveRef.current = () => {
    if (finished.current) return;
    onSave({ mode, sec, ids, idx, answers, revealed, texts, peeked });
  }; });
  const onFinish: Props['onFinish'] = (...args) => { finished.current = true; finishQuiz(...args); };
  useEffect(() => { saveRef.current(); }, [idx, answers, revealed, texts, peeked]);
  useEffect(() => {
    const save = () => saveRef.current();
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', save);
    return () => {
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', save);
      save();
    };
  }, []);

  // 키보드로 풀기: 숫자로 보기를 고르고 방향키·Enter로 문제를 넘긴다. 답을 적는 칸에서는 끼어들지 않는다
  const keyRef = useRef<(e) => void>(() => {});
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      keyRef.current(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // CBT처럼 글자 크기를 고른다(작게, 보통, 크게). 고른 값은 이 브라우저에 남긴다
  const [fs, setFs] = useState(() => { try { return localStorage.getItem('exam:font') || 'm'; } catch { return 'm'; } });
  const pickFs = (v: string) => { setFs(v); try { localStorage.setItem('exam:font', v); } catch { /* 무시 */ } };

  const q = byId[ids[idx]];
  const total = ids.length;
  const answered = Object.keys(answers).length;
  // 지금 문제 다음부터 한 바퀴 돌며 아직 답하지 않은 문제를 찾는다
  const nextOpen = (() => {
    for (let k = 1; k <= total; k++) { const j = (idx + k) % total; if (answers[ids[j]] === undefined) return j; }
    return -1;
  })();
  const markedCount = ids.filter(id => marks?.[id]?.on).length;
  const sel = answers[q.id];
  const shown = !!revealed[q.id];
  const wstat = stats[q.id];
  const verdict = isRight(q, sel) ? '정답' : q.kind ? '오답' : `오답이에요. 정답은 ${CIRC[q.a]}`;

  // 모든 모드에서 고르는 즉시 정답 여부와 해설을 보여준다.
  // 모의고사는 통계를 제출 시점에 한꺼번에 기록하고, 나머지는 바로 기록한다.
  const choose = (i: ExamAnswer) => {
    if (revealed[q.id]) return;
    setAnswers(a => ({ ...a, [q.id]: i }));
    setRevealed(r => ({ ...r, [q.id]: true }));
    if (!isExam) onPractice(q.id, isRight(q, i));
  };

  // 단답형은 허용 답안과 글자가 같으면 바로 정답 처리하고, 아니면 모범답안을 보여 주고 스스로 채점하게 한다.
  // strict 단답형(노트 문제)은 자동 채점만 한다: 허용 답안과 다르면 바로 오답
  const peek = () => {
    const t = texts[q.id] || '';
    if (q.kind === 'short' && t.trim() && q.acc?.some(x => normAns(x) === normAns(t))) choose('r');
    else if (q.strict) { if (t.trim()) choose('w'); }
    else setPeeked(p => ({ ...p, [q.id]: true }));
  };

  useLayoutEffect(() => { keyRef.current = (e) => {
    if (!q.kind && /^[1-5]$/.test(e.key) && Number(e.key) <= q.o.length) { e.preventDefault(); choose(Number(e.key) - 1); }
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target.tagName !== 'BUTTON')) { if (idx < total - 1) setIdx(idx + 1); }
    else if (e.key === 'ArrowLeft') { if (idx > 0) setIdx(idx - 1); }
  }; });

  return (
    <div className="fade-in exam-quiz">
      {header(title)}
      <div className="exam-quiz-body">
      <div className="exam-quiz-main">
      <div className="exam-qhead">
        <span className="prog">{idx + 1} / {total}</span>
        <span className="prog">답변 {answered}</span>
        <span className="exam-fs" role="group" aria-label="글자 크기">
          {[['s', '작게'], ['m', '보통'], ['l', '크게']].map(([v, t]) => (
            <button key={v} type="button" aria-pressed={fs === v} onClick={() => pickFs(v)}>{t}</button>
          ))}
        </span>
      </div>
      <div className="exam-pbar"><i style={{ width: `${Math.round(answered / total * 100)}%` }} /></div>

      <div className={`exam-qcard fs-${fs}`}>
        <div className="exam-qtop">
          <span className="qnum">Q{String(idx + 1).padStart(2, '0')}</span>
          <span className="exam-chip sec">{sections[q.sec].name}</span>
          <span className="exam-chip">{q.topic}</span>
          {wstat?.w > 0 && <span className="exam-chip wrong">누적 오답 {wstat.w}회</span>}
          <MarkButton on={!!marks?.[q.id]?.on} onClick={() => onMark(q.id)} />
        </div>
        <QuestionBody q={q} />
        {q.kind ? (
          <div className="exam-written">
            {q.kind === 'essay'
              ? <textarea rows={6} value={texts[q.id] || ''} disabled={shown} placeholder="답안을 적어 보세요. 적지 않고 바로 모범답안을 확인해도 됩니다." onChange={e => setTexts(t => ({ ...t, [q.id]: e.target.value }))} />
              : <input type="text" value={texts[q.id] || ''} disabled={shown} placeholder="답을 입력하세요" onChange={e => setTexts(t => ({ ...t, [q.id]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter' && !shown && !peeked[q.id]) peek(); }} />}
            {!shown && !peeked[q.id] && (
              <div className="exam-actions">
                <button className="exam-btn primary" disabled={q.strict && !(texts[q.id] || '').trim()} onClick={peek}>{q.strict ? '채점하기' : '답안 확인'}</button>
                {q.strict && <button className="exam-btn ghost" onClick={() => choose('w')}>모르겠어요</button>}
              </div>
            )}
            {q.strict && !shown && <p className="exam-written-hint">띄어쓰기와 대소문자는 상관없어요. 우리말과 영문 표기 모두 정답으로 인정해요.</p>}
            {!shown && peeked[q.id] && (
              <div className="exam-expl">
                <ModelAnswer q={q} />
                <div className="exam-written-ask">모범답안과 비교해 스스로 채점하세요.</div>
                <div className="exam-actions">
                  <button className="exam-btn primary" onClick={() => choose('r')}>맞았어요</button>
                  <button className="exam-btn" onClick={() => choose('w')}>틀렸어요</button>
                </div>
              </div>
            )}
          </div>
        ) : (
        <ul className="exam-opts">
          {q.o.map((opt, i) => {
            let cls = 'exam-opt';
            if (shown) { if (i === q.a) cls += ' right'; else if (i === sel) cls += ' wrong'; }
            else if (sel === i) cls += ' sel';
            return (
              <li key={i}>
                <button className={cls} disabled={shown} onClick={() => choose(i)}>
                  <span className="no">{i + 1}</span><span className="tx"><Rich text={opt} /></span>
                </button>
              </li>
            );
          })}
        </ul>
        )}
        <p className="sr-only" role="status">{shown ? verdict : ''}</p>
        {shown && (
          <div className={`exam-expl ${isRight(q, sel) ? 'ok' : 'bad'}`}>
            <div className="lab">{verdict}</div>
            {q.strict && (texts[q.id] || '').trim() && <div className="exam-my-answer">내 답 <b>{texts[q.id]}</b></div>}
            {q.kind && <ModelAnswer q={q} />}
            <div>{q.e}</div>
            {q.link &&<Link className="exam-note-link" to={q.link}>노트 다시 읽기 →</Link>}
            <QuestionSim key={`g${q.id}`} q={q} />
            <QuestionExplanation key={q.id} q={q} />
            <AskCookieAboutQuestion bank={studyBank} question={q} />
            {!q.kind && !isRight(q, sel) && <SimilarQuestion key={`s${q.id}`} q={q} />}
          </div>
        )}
        <div className="exam-actions">
          <button className="exam-btn" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>이전</button>
          {idx < total - 1
            ? <button className="exam-btn primary" onClick={() => setIdx(idx + 1)}>다음</button>
            : <button className="exam-btn primary" onClick={() => onFinish(quiz, answers, false)}>{isExam ? '제출하고 채점' : '결과 보기'}</button>}
          <span className="spacer" />
          <button className="exam-btn ghost" onClick={() => { if (confirm('진행 중인 풀이를 종료할까요? 안 푼 문제는 0점으로 계산해요.')) onFinish(quiz, answers, true); }}>그만두기</button>
        </div>
      </div>
      </div>

      {/* 넓은 화면에서는 문제 옆에 붙어 따라오고, 좁은 화면에서는 문제 아래로 내려간다 */}
      <aside className="exam-quiz-side">
        <div className="exam-quiz-side-title">답안 표기란 <span>{answered} / {total} 답변</span></div>
        <div className="exam-gridnav">
          {ids.map((id, i) => {
            let cls = 'gn';
            if (i === idx) cls += ' cur';
            if (answers[id] !== undefined) cls += isRight(byId[id], answers[id]) ? ' r' : ' w';
            if (marks?.[id]?.on) cls += ' mk';
            return <button key={id} className={cls} onClick={() => setIdx(i)} aria-label={`${i + 1}번${marks?.[id]?.on ? ', 북마크' : ''}`}>{i + 1}</button>;
          })}
        </div>
        <div className="exam-legend">
          <span><i className="r" />맞힘</span><span><i className="w" />틀림</span>
          <span><i />안 푼 문제 {total - answered}</span>{markedCount > 0 && <span><i className="mk" />북마크 {markedCount}</span>}
        </div>
        {nextOpen >= 0 && answered > 0 && <button type="button" className="exam-btn sm exam-jump" onClick={() => setIdx(nextOpen)}>안 푼 문제로</button>}
        <div className="exam-keyhint">{q.kind ? '키보드: 답을 적고 Enter로 채점, 입력칸 밖에서 ← →로 문제 이동' : `키보드: 숫자 1~${q.o?.length || 4} 보기 선택, ← →로 문제 이동`}</div>
      </aside>
      </div>
    </div>
  );
}
