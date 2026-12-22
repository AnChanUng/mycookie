import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';
import { account } from '../sync';
import { hardcodedQuestions } from '../hardcodedData';

const MAX_ANSWER_LENGTH = 5000;

const difficultyLabel = {
  BASIC: '기초',
  INTERMEDIATE: '중급',
  ADVANCED: '심화',
};

export default function QuestionPage() {
  const { id } = useParams();
  const [question, setQuestion] = useState(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [userAnswer, setUserAnswer] = useState('');
  const [gradeResult, setGradeResult] = useState(null);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState('');
  const [loading, setLoading] = useState(true);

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
    if (!userAnswer.trim() || userAnswer.length > MAX_ANSWER_LENGTH || grading) return;
    setGradeError('');
    setGradeResult(null);
    setGrading(true);
    try {
      const token = account()?.token;
      const res = await api.post(`/questions/${id}/grade`, { userAnswer },
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      setGradeResult(res.data);
      if (token && res.data.answerId == null) {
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
          placeholder="여기에 답변을 작성하세요..."
          value={userAnswer}
          onChange={e => {
            setUserAnswer(e.target.value);
            setGradeError('');
          }}
        />
        <p id="answer-limit">
          {userAnswer.length.toLocaleString('ko-KR')} / {MAX_ANSWER_LENGTH.toLocaleString('ko-KR')}자 · 비로그인 답안은 저장되지 않아요.
        </p>
        {gradeError && <p role="alert">{gradeError}</p>}
        <button
          className="submit-btn"
          onClick={handleGrade}
          disabled={grading || !userAnswer.trim() || userAnswer.length > MAX_ANSWER_LENGTH}
        >
          {grading ? '채점 중...' : '채점하기'}
        </button>

        {gradeResult && (
          <div className={gradeResult.score == null ? 'grade-result' : `grade-result grade-${gradeResult.grade}`}>
            {gradeResult.score != null && (
              <div className="grade-score-wrapper">
                <div className="grade-score-circle">{gradeResult.grade}</div>
                <div className="grade-points">{gradeResult.score}점</div>
              </div>
            )}
            <div className="grade-feedback">{gradeResult.feedback}</div>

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
