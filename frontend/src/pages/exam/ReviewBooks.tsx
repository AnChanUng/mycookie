import { useState } from 'react';
import ReviewCard from './ReviewCard';
import type { ExamQuestion, Marks, ReviewItem, Sections, Stats } from './types';

// 문제를 모아 보는 목록: 채점 결과, 틀린문제, 북마크
type BookProps = {
  studyBank: string; Q: ExamQuestion[]; ids: string[]; stats: Stats; sections: Sections; marks?: Marks; onMark?: (id: string) => void;
};

export function ReviewList({ studyBank, items, sections, defaultFilter, marks, onMark }: { studyBank: string; items: ReviewItem[]; sections: Sections; defaultFilter: string; marks?: Marks; onMark?: (id: string) => void }) {
  const [filter, setFilter] = useState(defaultFilter);
  const wrongs = items.filter(x => !x.ok);
  const list = filter === 'wrong' ? wrongs : items;
  return (
    <>
      <div className="exam-filters">
        <button className={`exam-btn sm ${filter === 'wrong' ? 'on' : ''}`} onClick={() => setFilter('wrong')}>오답 {wrongs.length}</button>
        <button className={`exam-btn sm ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>전체 {items.length}</button>
      </div>
      {list.length === 0
        ? <div className="empty"><div className="empty-icon">🎉</div>틀린 문제가 없습니다. 전부 정답입니다.</div>
        : <div className="exam-review">{list.map(it => <ReviewCard studyBank={studyBank} key={it.q.id} q={it.q} a={it.a} sections={sections} marked={marks?.[it.q.id]?.on} onMark={onMark} />)}</div>}
    </>
  );
}

export function WrongBook({ studyBank, Q, ids, stats, sections, marks, onMark }: BookProps) {
  const [filter, setFilter] = useState('all');
  if (!ids.length) return <div className="empty"><div className="empty-icon">📋</div>아직 틀린 문제가 없습니다. 모의고사나 영역별 연습을 먼저 풀어보세요.</div>;
  const has = new Set(Q.filter(q => ids.includes(q.id)).map(q => q.sec)); // 문제가 있는 영역만 탭으로 낸다
  const tabs = [['all', '전체'], ...Object.entries(sections).filter(([k]) => has.has(k)).map(([k, v]) => [k, v.name])];
  const qs = Q.filter(q => ids.includes(q.id) && (filter === 'all' || q.sec === filter))
    .sort((x, y) => stats[y.id].w - stats[x.id].w);
  return (
    <>
      <div className="exam-filters">
        {tabs.map(([k, t]) => {
          const cnt = k === 'all' ? ids.length : ids.filter(id => Q.find(q => q.id === id).sec === k).length;
          return <button key={k} className={`exam-btn sm ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{t} {cnt}</button>;
        })}
      </div>
      <div className="exam-review">
        {qs.map(q => (
          <ReviewCard
            studyBank={studyBank}
            key={q.id}
            q={q}
            sections={sections}
            marked={marks?.[q.id]?.on}
            onMark={onMark}
            extra={<><span className="exam-chip wrong">오답 {stats[q.id].w}회</span><span className="exam-chip">{stats[q.id].last === 'r' ? '해결' : '미해결'}</span></>}
          />
        ))}
      </div>
    </>
  );
}

export function MarkBook({ studyBank, Q, ids, stats, sections, marks, onMark }: BookProps) {
  const [filter, setFilter] = useState('all');
  if (!ids.length) return <div className="empty"><div className="empty-icon">☆</div>아직 북마크한 문제가 없습니다. 문제를 풀다가 ☆ 버튼을 눌러 표시해 두세요.</div>;
  const has = new Set(Q.filter(q => ids.includes(q.id)).map(q => q.sec)); // 문제가 있는 영역만 탭으로 낸다
  const tabs = [['all', '전체'], ...Object.entries(sections).filter(([k]) => has.has(k)).map(([k, v]) => [k, v.name])];
  const qs = Q.filter(q => ids.includes(q.id) && (filter === 'all' || q.sec === filter))
    .sort((x, y) => (marks[y.id]?.at || 0) - (marks[x.id]?.at || 0));
  return (
    <>
      <div className="exam-filters">
        {tabs.map(([k, t]) => {
          const cnt = k === 'all' ? ids.length : ids.filter(id => Q.find(q => q.id === id).sec === k).length;
          if (k !== 'all' && !cnt) return null;
          return <button key={k} className={`exam-btn sm ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{t} {cnt}</button>;
        })}
      </div>
      <div className="exam-review">
        {qs.map(q => {
          const s = stats[q.id];
          return (
            <ReviewCard
              studyBank={studyBank}
              key={q.id}
              q={q}
              sections={sections}
              marked
              onMark={onMark}
              extra={s ? <span className={`exam-chip ${s.last === 'w' ? 'wrong' : ''}`}>{s.last === 'w' ? `최근 오답, 지금까지 ${s.w}번 틀림` : '최근 정답'}</span> : <span className="exam-chip">아직 안 푼 문제</span>}
            />
          );
        })}
      </div>
    </>
  );
}
