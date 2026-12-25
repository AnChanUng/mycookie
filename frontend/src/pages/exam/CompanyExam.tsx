import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CPP_GROUPS, SOURCE_KINDS } from '../../data/examQuestions';
import { track } from '../../track';
import { tagBank } from '../../questionSim';
import { useExamProgress, recordAnswer, isMarked, toggleMark } from '../../hooks/useExamProgress';
import { account, recordsOwner } from '../../sync';
import { examFor } from '../../schedule';
import ScoreRing from '../../components/ScoreRing';
import CodingEntry from './CodingEntry';
import { Kind, StatTile } from './QuestionParts';
import Quiz from './Quiz';
import { MarkBook, ReviewList, WrongBook } from './ReviewBooks';
import { isRight, modeLabel, shuffle } from './quizHelpers';
import { examSize, scorePct, scoreTotal } from '../../bankRecords';
import type { Answers, Back, ExamCompany, ExamQuestion, ExamView, HistoryRow, Progress, QuizInfo, QuizState, ReviewItem, Sections } from './types';
import '../../styles/hub-list.css';

// 답을 하나라도 골랐거나 적어 둔 풀이인지
const hasAnswers = (r: Partial<QuizState> | null) => !!r && (Object.keys(r.answers || {}).length > 0 || Object.values(r.texts || {}).some(t => t.trim()));

// back: 목록으로 돌아가는 링크. 회사별 문제은행이 아닌 곳(컴퓨터일반)에서도 같은 풀이 화면을 쓴다
export function CompanyExam({ company, back = { to: '/exam', label: '← 기업별 기출문제' } }: { company: ExamCompany; back?: Back }) {
  const progress = useExamProgress(company.key);
  return <CompanyExamWithProgress company={company} back={back} progress={progress} />;
}

export function CompanyExamWithProgress({ company, back, progress, initialIds }: { company: ExamCompany; back: Back; progress: Progress; initialIds?: string[] }) {
  const Q = company.questions;
  const SECTIONS: Sections = company.sections;
  const secKeys = Object.keys(SECTIONS).filter(k => !SECTIONS[k].extra); // 모의고사 채점 영역
  const CPP = useMemo(() => company.extra || [], [company]); // C++ 집중 문제집 (모의고사 미포함)
  const RECALL = company.recall; // 응시 후기 복원 문제 (모의고사 미포함)
  const UNITS = company.units; // 단원별 문제집 (모의고사 미포함). 단원은 sections에 extra로 들어 있다
  const SETS = company.sets || []; // 실제 시험처럼 한 번에 치르는 고정 회차
  // 복기 회차와 예상 회차를 합친 은행은 모의고사·영역별 연습이 둘을 섞어 뽑고, 복원 문제가 따로 있는 은행은 나머지가 예상문제다
  const setKinds = [...new Set(SETS.map(s => s.kind).filter(Boolean))];
  const splitSets = setKinds.length > 1;
  const mainKind = splitSets ? 'mixed' : setKinds[0] || (RECALL ? 'predicted' : null);
  const label = (mode: string, sec?: string) => (mode === 'recall' && RECALL ? RECALL.title : modeLabel(SECTIONS, mode, sec, SETS));
  const ALL = useMemo(() => [...Q, ...CPP, ...(RECALL?.questions || []), ...(UNITS?.questions || [])], [Q, CPP, RECALL, UNITS]); // 오답노트·오답 다시 풀기 범위
  const byId = useMemo(() => {
    tagBank(company.key, ALL); // 그림 해설을 찾을 때 쓸 문제은행 표시
    return Object.fromEntries(ALL.map(q => [q.id, q]));
  }, [ALL, company.key]);
  const { data, save } = progress;
  // 풀던 문제는 새로고침하거나 탭을 닫아도 이어서 풀 수 있게 문제은행마다 한 건씩 저장해 둔다
  const RESUME_KEY = `exam-resume:${company.key}`;
  // 이어서 풀 주소는 이 화면의 주소로 적는다. 다른 화면으로 넘어가며 마지막으로 저장할 때는 주소창이 이미 다음 화면이라
  // window.location을 쓰면 엉뚱한 화면(예: 마지막으로 본 자격증 페이지)이 적혔다(이슈 #299)
  const { pathname: pagePath } = useLocation();
  const readSaved = () => {
    try {
      const r = JSON.parse(localStorage.getItem(RESUME_KEY));
      return r && Array.isArray(r.ids) && r.ids.length && r.ids.every(id => byId[id]) ? r : null;
    } catch {
      return null;
    }
  };
  const [saved, setSaved] = useState(readSaved);
  // 첫 화면의 "이어서 하기"로 들어오면(?resume=1) 안내를 거치지 않고 풀던 문제를 바로 연다
  // 다른 화면의 바로가기: ?q=문항id는 그 한 문제를, ?sec=영역키는 그 영역 연습을 바로 연다(첫 화면 실무형 카드 등)
  // draw가 있으면 영역별 출제 비율만큼 뽑는다. 안 푼 문제 → 마지막에 틀린 문제 → 맞힌 문제 순으로 우선한다
  const examIds = () => {
    if (!company.draw) return Q.map(q => q.id);
    const rank = (q: ExamQuestion) => { const s = data.stats[q.id]; return !s ? 0 : s.last === 'w' ? 1 : 2; };
    return Object.entries(company.draw).flatMap(([sec, n]) =>
      shuffle(Q.filter(q => q.sec === sec)).sort((x, y) => rank(x) - rank(y)).slice(0, n).map(q => q.id));
  };
  // 메뉴 첫 화면 표의 바로가기: ?start=exam은 모의고사를(회차가 있는 은행은 첫 회차를),
  // ?secs=영역,영역은 고른 영역 연습을 연다. &wrong=1이면 마지막에 틀린 문제만, &order=1이면 섞지 않는다.
  // ?set=회차키는 전공필기 첫 화면의 회차 버튼에서 그 회차 시험을 바로 연다
  const linked = () => {
    const params = new URLSearchParams(window.location.search);
    const set = params.get('set');
    if (set && SETS.some(x => x.key === set)) {
      const ids = Q.filter(q => q.set === set).map(q => q.id);
      if (ids.length) return { name: 'quiz', mode: 'set', sec: set, ids };
    }
    const one = params.get('q');
    if (one && byId[one]) return { name: 'quiz', mode: 'practice', sec: byId[one].sec, ids: [one] };
    const sec = params.get('sec');
    const secIds = sec && SECTIONS[sec] ? Q.filter(q => q.sec === sec).map(q => q.id) : [];
    if (secIds.length) return { name: 'quiz', mode: 'practice', sec, ids: secIds };
    if (params.get('start') === 'exam') {
      // 회차가 있는 은행은 첫 회차를 바로 연다
      if (SETS.length) {
        const ids = Q.filter(q => q.set === SETS[0].key).map(q => q.id);
        return ids.length ? { name: 'quiz', mode: 'set', sec: SETS[0].key, ids } : null;
      }
      const ids = examIds();
      return ids.length ? { name: 'quiz', mode: 'exam', ids } : null;
    }
    const secs = (params.get('secs') || '').split(',').filter(k => SECTIONS[k]);
    if (!secs.length) return null;
    let qs = Q.filter(q => secs.includes(q.sec));
    if (params.get('wrong')) qs = qs.filter(q => data.stats[q.id]?.last === 'w');
    const ids = params.get('order') ? qs.map(q => q.id) : shuffle(qs.map(q => q.id));
    if (!ids.length) return null;
    return secs.length === 1 ? { name: 'quiz', mode: 'practice', sec: secs[0], ids } : { name: 'quiz', mode: 'pick', sec: secs.join(','), ids };
  };
  // 답한 문제가 있는 풀이가 남아 있으면 바로가기로 덮어쓰지 않고 이어서 풀지 새로 시작할지 먼저 묻는다
  const [view, setView] = useState<ExamView>(() => {
    const direct = linked();
    if (saved && !direct && new URLSearchParams(window.location.search).has('resume')) return { name: 'quiz', mode: saved.mode, sec: saved.sec, ids: saved.ids, resume: saved };
    const next = initialIds?.length ? { name: 'quiz', mode: 'wrong', ids: initialIds } : direct;
    if (!next) return { name: 'home' };
    return hasAnswers(saved) ? { name: 'ask', next } : next;
  });
  // 표의 바로가기 주소(set, start, secs, wrong, order, sec, q)는 한 번 쓰고 지운다. 새로고침 때 같은 시험이 처음부터 다시 열리지 않게
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const once = ['set', 'start', 'secs', 'wrong', 'order', 'sec', 'q'].filter(k => params.has(k));
    if (!once.length) return;
    once.forEach(k => params.delete(k));
    const rest = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
  }, []);
  // 첫 화면은 문제 데이터를 읽지 않으므로, 거기서 보여 줄 이름 · 주소 · 풀이 종류를 함께 적어 둔다
  // 풀이를 연 뒤 다른 계정으로 바뀌었으면 앞 계정의 답안을 새 계정 쪽에 적지 않는다
  const [owner] = useState(recordsOwner);
  const saveResume = (state: QuizState) => {
    if (owner && owner !== recordsOwner()) return;
    try {
      localStorage.setItem(RESUME_KEY, JSON.stringify({ ...state, name: company.name, to: pagePath, label: label(state.mode, state.sec), at: Date.now() }));
    } catch { /* 저장 공간이 없으면 이어풀기만 포기한다 */ }
  };
  // 마지막으로 연 문제집. 풀던 문제가 없을 때 첫 화면이 이쪽으로 이어 준다
  useEffect(() => {
    try { localStorage.setItem('exam:last', JSON.stringify({ name: company.name, to: window.location.pathname, at: Date.now() })); } catch { /* 무시 */ }
  }, [company]);
  const clearResume = () => { try { localStorage.removeItem(RESUME_KEY); } catch { /* 무시 */ } setSaved(null); };
  // 회차가 없는 은행은 문제은행 전체가 모의고사 한 회분이다
  const hasSets = SETS.length > 0;
  const examCount = company.draw ? Object.values(company.draw).reduce((n, c) => n + c, 0) : Q.length;

  const wrongIds = ALL.filter(q => data.stats[q.id]?.last === 'w').map(q => q.id);
  const everWrongIds = ALL.filter(q => (data.stats[q.id]?.w || 0) > 0).map(q => q.id);
  const markedIds = ALL.filter(q => isMarked(data, q.id)).map(q => q.id);
  const onMark = (qid: string) => save(prev => ({ ...prev, marks: toggleMark(prev.marks, qid) }));


  const start = (mode: string, ids: string[], sec?: string) => {
    if (!ids.length) return;
    if (hasAnswers(readSaved()) && !confirm('풀던 문제를 지우고 새로 시작할까요? 답한 내용이 사라집니다.')) return;
    setView({ name: 'quiz', mode, sec, ids });
    window.scrollTo({ top: 0 });
  };

  const finish = (quiz: QuizInfo, answers: Answers, aborted: boolean) => {
    clearResume();
    const isExam = quiz.mode === 'exam' || quiz.mode === 'set'; // 회차 시험도 실전과 똑같이 기록·영역별 채점
    let score = 0;
    const secScore = Object.fromEntries(secKeys.map(k => [k, 0]));
    const secTotal = Object.fromEntries(secKeys.map(k => [k, quiz.ids.filter(id => byId[id].sec === k).length]));
    const items: ReviewItem[] = [];
    const graded: [string, boolean][] = [];
    quiz.ids.forEach(id => {
      const q = byId[id];
      const a = answers[id];
      if (a === undefined && aborted) return;
      const ok = isRight(q, a);
      if (isExam) graded.push([id, ok]);
      if (ok) { score++; if (q.sec in secScore) secScore[q.sec]++; }
      items.push({ q, a, ok });
    });
    // 그만둬도 분모는 출제한 문제 수다. 답한 문제만 세면 1문제만 맞혀도 100점이 된다
    const total = quiz.ids.length;
    if (items.length) {
      const entry = { at: Date.now(), mode: quiz.mode, sec: quiz.sec, score, total, asked: true, sections: isExam ? secScore : undefined };
      save(prev => ({ ...prev, stats: graded.reduce((stats, [id, ok]) => recordAnswer(stats, id, ok), prev.stats), history: [...prev.history, entry].slice(-200) }));
      track('exam', window.location.pathname, quiz.mode, { score, total: items.length });
    }
    setView({ name: 'result', result: { mode: quiz.mode, sec: quiz.sec, score, total, secScore, secTotal, items } });
    window.scrollTo({ top: 0 });
  };

  const recordPractice = (qid: string, correct: boolean) => save(prev => ({ ...prev, stats: recordAnswer(prev.stats, qid, correct) }));

  const header = (title: string, links = true) => (
    <div className="page-header exam-page-header">
      <Link to={back.to} className="back-link">{back.label}</Link>
      {links && (
        <div className="exam-books">
          <button
            type="button"
            className={`exam-book wrong${view.name === 'wrongbook' ? ' on' : ''}${everWrongIds.length ? ' has' : ''}`}
            disabled={!everWrongIds.length}
            title={everWrongIds.length ? '틀린 문제는 자동으로 쌓여요. 한 번이라도 틀린 문제를 모아 봅니다' : '아직 틀린 문제가 없습니다. 문제를 틀리면 자동으로 쌓입니다'}
            onClick={() => setView({ name: 'wrongbook' })}
          >
            <span className="n">{everWrongIds.length}</span>
            <span className="t"><i aria-hidden="true">✕</i>틀린문제</span>
          </button>
          <button
            type="button"
            className={`exam-book mark${view.name === 'markbook' ? ' on' : ''}${markedIds.length ? ' has' : ''}`}
            disabled={!markedIds.length}
            title={markedIds.length ? '내가 ★로 고른, 다시 풀고 싶은 문제 모아보기' : '아직 북마크한 문제가 없습니다. 다시 풀고 싶은 문제에 ☆를 눌러 두세요'}
            onClick={() => setView({ name: 'markbook' })}
          >
            <span className="n">{markedIds.length}</span>
            <span className="t"><i aria-hidden="true">★</i>북마크</span>
          </button>
        </div>
      )}
      <h1>{title}</h1>
      {account()
        ? <div className="exam-sync cloud"><i />{account().nickname} 계정에 저장돼서 다른 기기에서도 같은 기록을 볼 수 있어요</div>
        : <div className="exam-sync local"><i />지금은 이 브라우저에만 저장돼요. 로그인하면 다른 기기에서도 이어서 풀 수 있어요</div>}
    </div>
  );

  if (view.name === 'quiz') {
    return (
      <Quiz
        key={view.ids.join(',')}
        byId={byId}
        studyBank={company.key}
        stats={data.stats}
        mode={view.mode}
        title={label(view.mode, view.sec)}
        sec={view.sec}
        sections={SECTIONS}
        ids={view.ids}
        onPractice={recordPractice}
        onFinish={finish}
        resume={view.resume}
        onSave={saveResume}
        header={(t) => header(t, false)}
        marks={data.marks}
        onMark={onMark}
      />
    );
  }

  const resume = () => { setView({ name: 'quiz', mode: saved.mode, sec: saved.sec, ids: saved.ids, resume: saved }); window.scrollTo({ top: 0 }); };
  const answeredCount = Object.keys(saved?.answers || {}).length;

  if (view.name === 'ask') {
    return (
      <div className="fade-in">
        {header('풀던 문제가 있어요', false)}
        <p className="exam-eyebrow">{label(saved.mode, saved.sec)}</p>
        <div className="exam-actions">
          <button type="button" className="exam-btn primary" onClick={resume}>이어서 풀기 {answeredCount} / {saved.ids.length}</button>
          <button type="button" className="exam-btn" onClick={() => { clearResume(); setView(view.next); }}>지우고 새로 시작</button>
        </div>
      </div>
    );
  }

  if (view.name === 'result') {
    const r = view.result;
    const wrongs = r.items.filter(x => !x.ok);
    return (
      <div className="fade-in">
        {header('채점 결과')}
        <p className="exam-eyebrow">{label(r.mode, r.sec)}</p>
        <div className="exam-score"><span className="big">{r.score}</span><span className="of">/ {r.total}문제 ({r.total ? Math.round(r.score / r.total * 100) : 0}%)</span></div>
        {(r.mode === 'exam' || r.mode === 'set') && (
          <div className="exam-stats">
            {secKeys.map(k => <StatTile key={k} k={SECTIONS[k].name} v={r.secScore[k]} of={r.secTotal[k]} />)}
          </div>
        )}
        <div className="exam-actions">
          {wrongs.length > 0 && <button className="exam-btn primary" onClick={() => start('wrong', shuffle(wrongs.map(x => x.q.id)))}>틀린 {wrongs.length}문제 바로 다시 풀기</button>}
          <button className="exam-btn" onClick={() => setView({ name: 'home' })}>{company.abbr} 메인으로</button>
        </div>
        <ReviewList studyBank={company.key} items={r.items} sections={SECTIONS} defaultFilter={wrongs.length ? 'wrong' : 'all'} marks={data.marks} onMark={onMark} />
      </div>
    );
  }

  if (view.name === 'wrongbook') {
    return (
      <div className="fade-in">
        {header('틀린문제 모아보기')}
        <p className="exam-lede">틀리면 자동으로 쌓이는 기록입니다. 내가 직접 고르는 북마크와는 따로 관리됩니다. 한 번이라도 틀린 문제가 모두 나오며, 마지막 풀이에서 맞힌 문제는 "해결"로 표시되고, 아직 틀린 상태인 문제만 "오답 다시 풀기"에 나옵니다.</p>
        <div className="exam-actions">
          {wrongIds.length > 0 && <button className="exam-btn primary" onClick={() => start('wrong', shuffle(wrongIds))}>미해결 {wrongIds.length}문제 다시 풀기</button>}
          <button className="exam-btn" onClick={() => setView({ name: 'home' })}>{company.abbr} 메인으로</button>
        </div>
        <WrongBook studyBank={company.key} Q={ALL} ids={everWrongIds} stats={data.stats} sections={SECTIONS} marks={data.marks} onMark={onMark} />
      </div>
    );
  }

  if (view.name === 'markbook') {
    return (
      <div className="fade-in">
        {header('북마크 모아보기')}
        <p className="exam-lede">내가 별표(★)로 직접 고른, 다시 풀고 싶은 문제입니다. 맞혔는지 틀렸는지와 상관없이 별표를 다시 눌러 해제할 때까지 남아 있고, 틀리면 자동으로 쌓이는 틀린문제와는 따로 저장됩니다.</p>
        <div className="exam-actions">
          {markedIds.length > 0 && <button className="exam-btn primary" onClick={() => start('marked', shuffle(markedIds))}>북마크 {markedIds.length}문제 다시 풀기</button>}
          <button className="exam-btn" onClick={() => setView({ name: 'home' })}>{company.abbr} 메인으로</button>
        </div>
        <MarkBook studyBank={company.key} Q={ALL} ids={markedIds} stats={data.stats} sections={SECTIONS} marks={data.marks} onMark={onMark} />
      </div>
    );
  }

  // 첫 화면의 시험 일정에 이 문제집이 걸려 있으면 남은 날로 하루 목표를 계산해 보여 준다
  const goal = examFor(window.location.pathname);
  const unseen = ALL.filter(q => !data.stats[q.id]).length;
  const plan = goal && { ...goal, unseen, perDay: Math.ceil(unseen / Math.max(goal.left, 1)) };

  const exams = data.history.filter(h => h.mode === 'exam' || h.mode === 'set');
  const sizeOf = (h: HistoryRow) => scoreTotal(h, examSize(company, h));
  const pct = (h: HistoryRow) => scorePct(h, sizeOf(h));
  const scored = exams.filter(h => h.total > 0);
  const best = scored.reduce((b, h) => Math.max(b, pct(h)), 0);
  const last = scored.at(-1);
  // 회차가 있으면 아직 안 본 회차를 먼저 권한다
  const nextSet = SETS.find(s => !exams.some(h => h.mode === 'set' && h.sec === s.key)) || SETS[0];
  const startMain = () => (nextSet ? start('set', Q.filter(q => q.set === nextSet.key).map(q => q.id), nextSet.key) : start('exam', examIds()));
  const areas = Object.values(SECTIONS).filter(sec => !sec.extra && !sec.unit).map(sec => sec.name);

  const setsBlock = (
    <>
      <div className="section-title">회차별 모의고사</div>
      <p className="exam-lede">{company.setsDescription || <>실제 시험과 같은 문항 수와 영역 구성으로 묶은 고정 세트입니다. {splitSets && '복기 기반 회차는 응시 후기에 복원된 문항을 따라 만들었고, 예상문제 회차는 같은 경향으로 새로 만든 문제입니다. '}각 회차는 같은 문제를 같은 순서로 출제하므로 다시 풀었을 때 점수를 비교할 수 있습니다.</>}</p>
      <div className={`exam-sections${SETS.length === 1 ? ' wide' : ''}`}>
        {SETS.map(s => {
          const qs = Q.filter(q => q.set === s.key);
          const done = qs.filter(q => data.stats[q.id]).length;
          const right = qs.filter(q => data.stats[q.id]?.last === 'r').length;
          return (
            <button key={s.name} className="exam-section" onClick={() => start('set', qs.map(q => q.id), s.key)}>
              <span className="t">{s.name}<Kind kind={s.kind} /></span>
              <span className="d">{s.sub}</span>
              <span className="d">{qs.length}문제, 시간 제한 없음{done > 0 && `. 최근 ${done}문제 중 ${right}문제 정답`}</span>
              <span className="bar"><i style={{ width: `${qs.length ? Math.round(right / qs.length * 100) : 0}%` }} /></span>
            </button>
          );
        })}
      </div>
    </>
  );

  const startLabel = nextSet ? `${nextSet.name} 시작하기` : '모의고사 시작하기';

  return (
    <div className="fade-in exam-home">
      {/* 제목, 시작 버튼, 내 점수를 한 카드에 둔다. 점수는 한 번이라도 풀었을 때만 보여 준다 */}
      <header className="page-header exam-start">
        <div className="exam-start-main">
          <Link to={back.to} className="back-link">{back.label}</Link>
          <h1>{company.name}</h1>
          <p className="exam-start-areas">{areas.join(', ')}</p>
          <div className="exam-start-acts">
            {saved
              ? <button type="button" className="exam-start-cta" onClick={resume}>이어서 풀기 {answeredCount} / {saved.ids.length}<span aria-hidden="true">→</span></button>
              : <button type="button" className="exam-start-cta" onClick={startMain}>{startLabel}<span aria-hidden="true">→</span></button>}
            {saved && <button type="button" className="exam-start-sub" onClick={startMain}>{startLabel}</button>}
            {saved && <button type="button" className="exam-start-sub" onClick={() => { if (confirm('풀던 기록을 지울까요? 모의고사는 답한 내용이 채점되지 않고 사라집니다.')) clearResume(); }}>풀던 기록 지우기</button>}
            {company.key === 'practical' && <Link className="exam-start-sub" to="/web/practical/spring-written">Spring 서술형 풀기</Link>}
          </div>
          <p className="exam-start-hint">{nextSet ? `모두 ${SETS.length}회` : `${examCount}문제${company.draw ? `(전체 ${Q.length}문제에서 출제)` : ''}`}, 시간 제한 없이 풀고 한 번에 채점해요.{!account() && ' 로그인하면 다른 기기에서도 이어서 풀 수 있어요.'}</p>
        </div>
        {last && <ScoreRing percent={best} label="최고 점수" title={`최고 점수 ${best}%`} rows={[
          { name: '최근 점수', value: `${last.score} / ${sizeOf(last)}` },
          { name: '응시', value: `${exams.length}회` },
        ]} />}
      </header>
      {plan && (
        <div className="exam-plan">
          <b>{plan.name} {plan.left === 0 ? 'D-DAY' : `D-${plan.left}`}</b>
          <span>
            {plan.unseen > 0
              ? `아직 안 푼 문제가 ${plan.unseen}개예요. 시험 전까지 다 보려면 하루 ${plan.perDay}문제씩 풀면 돼요`
              : '이 문제집의 문제를 모두 한 번씩 풀었습니다'}
            {wrongIds.length > 0 && `. 다시 풀 오답은 ${wrongIds.length}개`}
          </span>
        </div>
      )}
      {everWrongIds.length + markedIds.length > 0 && (
        <div className="exam-books-row">
          {everWrongIds.length > 0 && <div className="exam-books-card">
            <div><b>틀린 문제</b><small>{wrongIds.length ? `${wrongIds.length}문제 남음` : '모두 다시 맞혔어요'}</small></div>
            <button type="button" className="eh-btn" onClick={() => setView({ name: 'wrongbook' })}>모아 보기</button>
            {wrongIds.length > 0 && <button type="button" className="eh-btn line" onClick={() => start('wrong', shuffle(wrongIds))}>다시 풀기</button>}
          </div>}
          {markedIds.length > 0 && <div className="exam-books-card">
            <div><b>북마크</b><small>{markedIds.length}문제</small></div>
            <button type="button" className="eh-btn" onClick={() => setView({ name: 'markbook' })}>모아 보기</button>
            <button type="button" className="eh-btn line" onClick={() => start('marked', shuffle(markedIds))}>다시 풀기</button>
          </div>}
        </div>
      )}
      {hasSets && setsBlock}

      {/* 문제집 설명은 띄우지 않는다. 복기 문제처럼 꼭 알아야 할 것만 한 줄로 */}
      {SOURCE_KINDS[company.source?.kind]?.short && <p className="exam-source-note">{SOURCE_KINDS[company.source.kind].short}</p>}
      {company.references?.map(ref => <p key={ref.url}><a href={ref.url} target="_blank" rel="noreferrer">{ref.title} ↗</a></p>)}

      {/* 실제 시험을 복원한 문제는 예상문제보다 먼저 보이게 맨 위에 둔다 */}
      {RECALL && (
        <>
          <div className="section-title">{RECALL.title}<Kind kind="recall" /></div>
          <div className="exam-sections">
            <button className="exam-section" onClick={() => start('recall', RECALL.questions.map(q => q.id))}>
              <span className="t">순서대로 풀기</span>
              <span className="d">프로그래밍, DB와 네트워크, 전산학일반 순서로 한 문제씩 바로 채점해요</span>
              <span className="d">{RECALL.questions.length}문제, 최근 정답 {RECALL.questions.filter(q => data.stats[q.id]?.last === 'r').length}/{RECALL.questions.filter(q => data.stats[q.id]).length}</span>
              <span className="bar"><i style={{ width: `${Math.round(RECALL.questions.filter(q => data.stats[q.id]?.last === 'r').length / RECALL.questions.length * 100)}%` }} /></span>
            </button>
            <button className="exam-section" onClick={() => start('recall', shuffle(RECALL.questions.map(q => q.id)))}>
              <span className="t">섞어서 풀기</span>
              <span className="d">같은 문제를 무작위 순서로 출제</span>
              <span className="d">틀린 문제는 오답노트에 함께 쌓입니다</span>
            </button>
          </div>
        </>
      )}

      {UNITS && (
        <>
          <div className="section-title">{UNITS.title}</div>
          <div className="exam-sections">
            {Object.entries(SECTIONS).filter(([, s]) => s.unit).map(([k, s]) => {
              const qs = UNITS.questions.filter(q => q.sec === k);
              const done = qs.filter(q => data.stats[q.id]).length;
              const right = qs.filter(q => data.stats[q.id]?.last === 'r').length;
              return (
                <button key={k} className="exam-section" onClick={() => start('unit', qs.map(q => q.id), k)}>
                  <span className="t">{s.name}</span>
                  <span className="d">{s.sub}</span>
                  <span className="d">{qs.length}문제{done > 0 && `, 최근 ${done}문제 중 ${right}문제 정답`}</span>
                  <span className="bar"><i style={{ width: `${qs.length ? Math.round(right / qs.length * 100) : 0}%` }} /></span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {company.coding && <CodingEntry coding={company.coding} />}

      {CPP.length > 0 && (
        <>
          <div className="section-title">C++ 집중 문제집<Kind kind={mainKind} /></div>
          <p className="exam-lede">HF 프로그래밍 영역에서 자주 나오는 C++ 실행 결과와 개념 문제 {CPP.length}문항. 모의고사 60문제와는 별도이며, 한 문제씩 즉시 채점되고 틀린 문제는 오답노트에 함께 쌓입니다.</p>
          <div className="exam-sections">
            <button className="exam-section cpp" onClick={() => start('cpp', shuffle(CPP.map(q => q.id)), 'all')}>
              <span className="t">전체 문제 풀기</span>
              <span className="d">세 분야를 섞어서 무작위 순서로 출제</span>
              <span className="d">{CPP.length}문제, 최근 정답 {CPP.filter(q => data.stats[q.id]?.last === 'r').length}/{CPP.filter(q => data.stats[q.id]).length}</span>
              <span className="bar"><i style={{ width: `${Math.round(CPP.filter(q => data.stats[q.id]?.last === 'r').length / CPP.length * 100)}%` }} /></span>
            </button>
            {Object.entries(CPP_GROUPS).map(([k, g]) => {
              const qs = CPP.filter(q => q.grp === k);
              const done = qs.filter(q => data.stats[q.id]).length;
              const right = qs.filter(q => data.stats[q.id]?.last === 'r').length;
              return (
                <button key={k} className="exam-section cpp" onClick={() => start('cpp', shuffle(qs.map(q => q.id)), k)}>
                  <span className="t">{g.name}</span>
                  <span className="d">{g.sub}</span>
                  <span className="d">{qs.length}문제{done > 0 && `, 최근 ${done}문제 중 ${right}문제 정답`}</span>
                  <span className="bar"><i style={{ width: `${qs.length ? Math.round(right / qs.length * 100) : 0}%` }} /></span>
                </button>
              );
            })}
          </div>
        </>
      )}

    </div>
  );
}
