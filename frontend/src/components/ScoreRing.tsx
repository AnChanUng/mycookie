import './ScoreRing.css';

// 비율 원 그래프와 그 아래 숫자 몇 줄. 오답노트와 문제집 첫 화면이 함께 쓴다
export default function ScoreRing({ percent, label, title, rows }: { percent: number; label: string; title: string; rows: { name: string; value: string; className?: string }[] }) {
  return (
    <div className="score-ring">
      <svg viewBox="0 0 120 120" role="img" aria-label={title}>
        <circle className="score-ring-bg" cx="60" cy="60" r="50" />
        {percent > 0 && <circle className="score-ring-fg" cx="60" cy="60" r="50" pathLength="100" strokeDasharray={`${percent} 100`} />}
        <text x="60" y="58" className="score-ring-n">{percent}%</text>
        <text x="60" y="77" className="score-ring-k">{label}</text>
      </svg>
      <dl>{rows.map(r => <div key={r.name}><dt>{r.name}</dt><dd className={r.className}>{r.value}</dd></div>)}</dl>
    </div>
  );
}
