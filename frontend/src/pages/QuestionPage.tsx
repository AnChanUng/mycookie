import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';
import { account, onAccountChange } from '../sync';
import { hardcodedQuestions } from '../hardcodedData';

const MAX_ANSWER_LENGTH = 5000;

const difficultyLabel = {
  BASIC: '기초',
  INTERMEDIATE: '중급',
  ADVANCED: '심화',
};

function AnswerHistory({ id, token }: { id: string; token: string }) {
  const [entries, setEntries] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get(`/questions/${id}/answers`, {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    }).then(({ data }) => setEntries(data))
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [id, token]);
  if (failed) return <p role="alert">이력을 불러오지 못했어요. 로그인 상태를 확인하고 다시 열어 주세요.</p>;
  if (!entries) return <p role="status">제출 이력을 불러오는 중…</p>;
  if (!entries.length) return <p>이 문제에 저장된 채점 기록이 없어요.</p>;
  return (
    <ol className="cs-grade-history" aria-label="내 제출 이력">
      {entries.map(entry => (
        <li key={entry.answerId}>
          <details>
            <summary>
              <strong>{entry.score}점</strong>{' '}
              <time dateTime={entry.createdAt}>{entry.createdAt?.replace('T', ' ').slice(0, 16)}</time>
            </summary>
            <p>{entry.feedback}</p>
          </details>
        </li>
      ))}
    </ol>
  );
}

const currentToken = () => account()?.token ?? '';

export default function QuestionPage() {
  const { id } = useParams();
  const token = useSyncExternalStore(onAccountChange, currentToken);
  return <QuestionDetail key={id} id={id} token={token} />;
}

function QuestionDetail({ id, token }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lastSaved, setLastSaved] = useState(null);
  const [question, setQuestion] = useState(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [userAnswer, setUserAnswer] = useState('');
  const [gradeResult, setGradeResult] = useState(null);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState('');
  const [loading, setLoading] = useState(true);

  const lastToken = useRef(token);
  useEffect(() => {
    // 비로그인으로 쓰던 답안은 로그인해도 남긴다. 로그아웃하거나 계정이 바뀌면 지운다
    const signedIn = !lastToken.current && !!token;
    lastToken.current = token;
    setHistoryOpen(false);
    setLastSaved(null);
    setGradeResult(null);
    setGradeError('');
    if (!signedIn) setUserAnswer('');
  }, [token]);

  useEffect(() => {
    setLoading(true);
    setShowAnswer(false);
    setUserAnswer('');
    setGradeError('');
    setGradeResult(null);
    api.get(`/questions/${id}`)
      .then(res => setQuestion(res.data))
      .catch(() => {
        const fallback = hardcodedQuestions.find(q => q.id === Number(id));
        setQuestion(fallback || null);
      })
      .finally(() => setLoading(false));
    api.post(`/questions/${id}/study`).catch(() => {});
  }, [id]);

  const handleGrade = async () => {
    if (!userAnswer.trim() || userAnswer.length > MAX_ANSWER_LENGTH || grading || gradeResult?.answerId != null) return;
    setGradeError('');
    setGradeResult(null);
    setGrading(true);
    try {
      const token = currentToken();
      const res = await api.post(`/questions/${id}/grade`, { userAnswer },
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      if (token !== currentToken()) return;
      setGradeResult(res.data);
      if (res.data.answerId != null) setLastSaved(res.data.answerId);
      if (token && res.data.score != null && res.data.answerId == null) {
        setGradeError('채점은 완료됐지만 답안이 저장되지 않았어요. 로그인 상태를 확인해 주세요.');
      }
      if (res.data.score == null) setShowAnswer(true);
    } catch (e) {
      setGradeError(e?.response?.data?.error || '채점하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setGrading(false);
    }
  };


  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        불러오는 중...
      </div>
    );
  }

  if (!question) {
    return (
      <div className="empty">
        <div className="empty-icon">❓</div>
        질문을 찾을 수 없습니다
      </div>
    );
  }

  return (
    <div className="question-detail fade-in">
      <div className="page-header">
        <Link to={`/category/${question.categorySlug}`} className="back-link">
          ← {question.categoryName}
        </Link>
        <h1>{question.title}</h1>
        <div className="question-meta" style={{ marginTop: 4 }}>
          <span className={`badge badge-${question.difficulty.toLowerCase()}`}>
            {difficultyLabel[question.difficulty] || question.difficulty}
          </span>
          {question.studyCount > 0 && (
            <span className="badge badge-study">학습 {question.studyCount}회</span>
          )}
        </div>
      </div>



      {question.content && (
        <div className="question-content">{question.content}</div>
      )}

      {/* Grading Section */}
      <div className="grading-section">
        <h2>답변 작성</h2>
        <textarea
          className="answer-input"
          aria-label="서술형 답안"
          aria-describedby="answer-limit"
          maxLength={MAX_ANSWER_LENGTH}
          readOnly={grading}
          placeholder="여기에 답변을 작성하세요..."
          value={userAnswer}
          onChange={e => {
            setUserAnswer(e.target.value);
            setGradeError('');
            setGradeResult(null);
          }}
        />
        <p id="answer-limit">
          {userAnswer.length.toLocaleString('ko-KR')} / {MAX_ANSWER_LENGTH.toLocaleString('ko-KR')}자
          {!token && ' · 비로그인 답안은 저장되지 않아요.'}
        </p>
        {gradeError && <p role="alert">{gradeError}</p>}
        <button
          className="submit-btn"
          onClick={handleGrade}
          disabled={grading || !userAnswer.trim() || userAnswer.length > MAX_ANSWER_LENGTH || gradeResult?.answerId != null}
        >
          {grading ? '채점 중...' : gradeResult?.answerId != null ? '저장 완료' : '채점하기'}
        </button>

        {gradeResult && (
          <div className={gradeResult.score == null ? 'grade-result' : `grade-result grade-${gradeResult.grade}`}>
            {gradeResult.score != null && (
              <div className="grade-score-wrapper">
                <div className="grade-score-circle">{gradeResult.grade}</div>
                <div className="grade-points">{gradeResult.score}점</div>
              </div>
            )}
            <div className="grade-feedback" role="status">{gradeResult.feedback}</div>

            {gradeResult.matchedKeywords?.length > 0 && (
              <div className="keywords-section">
                <div className="keywords-label">설명에 사용한 키워드</div>
                <div className="keywords">
                  {gradeResult.matchedKeywords.map((k, i) => (
                    <span key={i} className="keyword-matched">{k}</span>
                  ))}
                </div>
              </div>
            )}
            {gradeResult.missedKeywords?.length > 0 && (
              <div className="keywords-section" style={{ marginTop: 14 }}>
                <div className="keywords-label">설명이 더 필요한 키워드</div>
                <div className="keywords">
                  {gradeResult.missedKeywords.map((k, i) => (
                    <span key={i} className="keyword-missed">{k}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {token && (
          <>
            <button type="button" className="toggle-btn" aria-expanded={historyOpen}
              onClick={() => setHistoryOpen(!historyOpen)}>
              {historyOpen ? '내 제출 이력 닫기' : '내 제출 이력 보기'}
            </button>
            {historyOpen && <AnswerHistory key={lastSaved ?? 'history'} id={id} token={token} />}
          </>
        )}
      </div>

      {/* Model Answer Section */}
      <div className="answer-section">
        <h2>모범답안</h2>
        <button className="toggle-btn" onClick={() => setShowAnswer(!showAnswer)}>
          {showAnswer ? '모범답안 숨기기' : '모범답안 보기'}
        </button>
        {showAnswer && question.answer && (
          <div className="answer-box">
            {question.answer}
          </div>
        )}
      </div>
    </div>
  );
}
