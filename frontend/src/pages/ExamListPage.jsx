import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { COMPANIES, EXAM_CATEGORIES, companyPath } from '../data/examQuestions';
import { ContinueStrip, HubHead, HubLinks, HubNote, HubSection } from '../components/HubList';
import { readProgress, recentScore } from '../bankRecords';

// 전공필기 첫 화면. 분류를 고르는 중간 화면 없이 기업을 바로 보여 주고, 줄의 회차나 모의고사 버튼 한 번으로 시험을 연다.
// 회차가 있는 기업은 위에 한 줄씩, 나머지는 두 칸으로 촘촘하게 둔다. /exam/category/:category 는 그 분류 탭을 연 같은 화면이다
export default function ExamListPage() {
  const { category: key } = useParams();
  const category = key && EXAM_CATEGORIES.find(c => c.key === key);
  if (key && (!category || category.key === 'tech')) return <Navigate to="/exam" replace />;
  if (category?.hub) return <Navigate to={`/${category.hub}`} replace />;
  return <ExamHub key={category?.key || 'all'} initial={category?.key} />;
}

const CATEGORIES = EXAM_CATEGORIES.filter(cat => !cat.hub && cat.key !== 'tech');
const BANKS = COMPANIES.filter(c => CATEGORIES.some(x => x.key === c.category));
const plain = s => (s || '').replace(/\s*·\s*/g, ', ');
// 회차 버튼 이름. "예상문제 2회"처럼 이름에 회차 번호가 있으면 그 번호를 쓴다
const roundLabel = (s, i) => `${s.name.match(/(\d+)\s*회/)?.[1] || i + 1}회`;
const hasSets = c => c.ready && c.sets?.length > 0;

// 회차마다 마지막으로 본 점수
function setScores(bank) {
  const out = {};
  for (const h of readProgress(bank)?.history || []) {
    if (h.mode === 'set' && h.total > 0) out[h.sec] = Math.round(h.score / h.total * 100);
  }
  return out;
}

const roundsRow = c => {
  const scores = setScores(c.key);
  return {
    key: c.key, title: c.name, meta: plain(c.meta), more: companyPath(c),
    acts: c.sets.map((s, i) => ({
      label: roundLabel(s, i), to: `${companyPath(c)}?set=${s.key}`, title: `${c.name} ${s.name}`,
      ...(scores[s.key] !== undefined && { look: 'done', small: `${scores[s.key]}점` }),
    })),
  };
};

const examRow = c => {
  if (!c.ready) return { key: c.key, title: c.name, meta: plain(c.meta), acts: [{ label: '준비 중', look: 'off' }] };
  const sc = recentScore(c.key);
  return {
    key: c.key, title: c.name, meta: plain(c.meta), score: sc && `최근 ${sc.pct}점`, more: companyPath(c),
    acts: [{ label: '모의고사', to: `${companyPath(c)}?start=exam`, title: `${c.name} 모의고사`, look: 'line' }],
  };
};

const PRACTICE = [
  { to: '/topics', title: '주제별 통합', sub: '8과목, 과목마다 20문제씩' },
  { to: '/calc', title: '계산 무한 연습', sub: '스케줄링, 서브넷 등 19종' },
  { to: '/notes', title: '전공노트', sub: '개념을 읽고 문제로 확인' },
  { to: '/duel', title: '친구와 CS 대결', sub: '같은 10문제로 1:1' },
  { to: '/quests', title: '오늘의 퀘스트', sub: '하루 5, 15, 30문제' },
  { to: '/bug-hunt', title: '버그 찾기', sub: '코드를 읽고 원인 찾기' },
];

function ExamHub({ initial }) {
  const navigate = useNavigate();
  const [cat, setCat] = useState(initial || CATEGORIES[0].key);
  const [word, setWord] = useState('');
  // 탭을 바꾸면 주소도 바꿔 둔다. 기업 화면의 뒤로 가기가 그 탭으로 돌아온다
  const pick = k => {
    setCat(k);
    navigate(k === CATEGORIES[0].key ? '/exam' : `/exam/category/${k}`, { replace: true });
  };
  const w = word.trim();
  // 이름으로 찾을 때는 탭과 상관없이 모든 기업에서 찾는다
  const list = w ? BANKS.filter(c => c.name.includes(w)) : BANKS.filter(c => c.category === cat);
  const single = list.filter(c => !hasSets(c));
  const ready = BANKS.filter(c => c.ready);
  const stats = [
    { value: ready.length, label: '기업' },
    { value: ready.reduce((s, c) => s + c.questions.length, 0), label: '문항' },
  ];

  return (
    <div className="fade-in">
      <HubHead title="전공필기" lede="기업을 찾아 회차나 모의고사를 누르면 바로 시작해요." stats={stats} />

      <div className="eh-bar">
        <div className="eh-tabs" role="tablist" aria-label="분류">
          {CATEGORIES.map(c => (
            <button key={c.key} type="button" role="tab" aria-selected={cat === c.key} className={cat === c.key ? 'on' : ''} onClick={() => pick(c.key)}>
              {c.name}<em>{BANKS.filter(x => x.category === c.key).length}</em>
            </button>
          ))}
        </div>
        <input className="eh-search" type="search" value={word} onChange={e => setWord(e.target.value)} placeholder="기업 이름으로 찾기" aria-label="기업 이름으로 찾기" />
      </div>

      <ContinueStrip within={['/exam/']} />

      {!list.length && <p className="eh-empty">찾는 기업이 없어요</p>}
      <HubSection title="회차별 모의고사" note="회차를 누르면 바로 시작해요" rows={list.filter(hasSets).map(roundsRow)} />
      <HubSection title="기업 모의고사" note={`${single.length}곳, 한 번에 실전처럼 풀어요`} rows={single.map(examRow)} grid />
      <HubLinks title="과목으로 연습하기" note="기업 구분 없이 풀어요" links={PRACTICE} />

      <HubNote>풀이 기록과 오답은 이 브라우저에 저장됩니다. 다른 기기로 옮기거나 브라우저 데이터를 지우기 전에는 문제집 화면에서 JSON으로 내려받아 두세요.</HubNote>
    </div>
  );
}
