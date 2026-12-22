import { CHANGELOG, type ChangelogEntry } from '../data/changelog';
import './InfoPages.css';

// 같은 연, 월의 기록을 한 묶음으로 모은다(데이터는 최신순)
const MONTHS: { key: string; label: string; entries: ChangelogEntry[] }[] = [];
for (const entry of CHANGELOG) {
  const key = entry.date.slice(0, 7);
  if (MONTHS.at(-1)?.key !== key) MONTHS.push({ key, label: `${key.slice(0, 4)}년 ${Number(key.slice(5))}월`, entries: [] });
  MONTHS.at(-1)!.entries.push(entry);
}

// 공개 패치노트. 넓은 화면에서는 왼쪽 월 목록으로 이동하고, 오른쪽에서 버전, 제목, 바뀐 내용을 나란히 본다
export default function ChangelogPage() {
  return (
    <article className="info-page changelog-page">
      <header className="info-hero">
        <h1>패치노트</h1>
        <p>마이쿠키의 새 기능과 변경 사항을 안내합니다.</p>
      </header>
      <div className="changelog-layout">
        <nav className="changelog-months" aria-label="월별 바로가기">
          <ul>
            {MONTHS.map(m => (
              <li key={m.key}><a href={`#month-${m.key}`}>{m.label}<small>{m.entries.length}</small></a></li>
            ))}
          </ul>
        </nav>
        <div>
          {MONTHS.map(m => (
            <section key={m.key} className="changelog-group" aria-labelledby={`month-${m.key}`}>
              <h2 id={`month-${m.key}`}>{m.label}</h2>
              <ol className="changelog-list">
                {m.entries.map(e => (
                  <li key={e.version || e.date} className="changelog-entry">
                    <div className="changelog-meta">
                      {e.version && <span className="changelog-version">v{e.version}</span>}
                      <time dateTime={e.date}>{e.date.replaceAll('-', '.')}</time>
                    </div>
                    <h3>{e.title}</h3>
                    <ul>{e.items.map(text => <li key={text}>{text}</li>)}</ul>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}
