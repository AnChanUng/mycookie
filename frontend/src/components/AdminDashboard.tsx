import { useMemo, useState } from 'react';
import './AdminDashboard.css';

// 관리자 화면 첫 탭. 방문자 수(오늘, 7일, 30일, 누적)와 일별 추이, 기기, 시간대, 많이 본 페이지, 유입 경로를 한 화면에 모은다.
// 숫자는 모두 GET /admin/usage 응답(data)에서 오고, 30일 방문자는 조회 기간이 30일이 아닐 때 공개 지표(metrics)의 값을 쓴다.
// 큰 숫자 카드 위에 추이 그래프 하나를 두는 구성은 Vercel Analytics, Plausible 같은 방문 통계 화면을 참고했다
type Sum = { visitors: number; views: number; exams: number };
type Day = Sum & { day: string };
type Usage = {
  days: number; today: Sum; week: Sum; range: Sum; all: Sum; newToday: number; active: number; studying?: number;
  daily: Day[]; hours: number[]; devices: { device: string; count: number }[];
  pages: { path: string; count: number; visitors: number }[]; referrers: { referrer: string; count: number }[];
};
type Props = {
  data: Usage;
  metrics?: { visitors30d?: number; registeredAccounts?: number } | null;
  sys?: { accounts?: { total: number; joined24h: number; joined7d: number } } | null;
  reports?: { open?: number } | null;
  pageName: (path: string) => string;
  onOpen: (tab: string) => void;
};

const num = (n?: number | null) => (typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('ko-KR') : '–');
const METRICS = [['visitors', '방문자', '명'], ['views', '조회', '회'], ['exams', '풀이 완료', '건']] as const;
type MetricKey = (typeof METRICS)[number][0];
const shortDay = (day: string) => day.slice(5).replace('-', '.');

// 어제와 견준 오늘의 증감. 어제가 0이면 비율을 낼 수 없어 null
function delta(today: number, yesterday?: number) {
  if (typeof yesterday !== 'number' || yesterday <= 0) return null;
  return Math.round((today - yesterday) / yesterday * 100);
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - (v / max) * 24}`).join(' ');
  return (
    <svg className="ad-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <polygon points={`0,30 ${points} 100,30`} />
      <polyline points={points} />
    </svg>
  );
}

// 숫자 카드. 다른 탭(pages/AdminPage.tsx, UsageInsights.tsx)도 같이 쓴다. tone을 안 주면 놓인 순서대로 색이 정해진다. 글자 값("정상" 등)은 그대로 보인다
export function Kpi({ label, value, unit = '명', note, badge, tone, children }: { label: string; value?: number | string | null; unit?: string; note?: string; badge?: { text: string; up: boolean } | null; tone?: string; children?: React.ReactNode }) {
  return (
    <article className="ad-kpi" style={tone ? { '--ad-tone': tone } as React.CSSProperties : undefined}>
      <header><span>{label}</span>{badge && <em className={badge.up ? 'up' : 'down'}>{badge.text}</em>}</header>
      <strong>{typeof value === 'string' ? value : num(value)}<small>{unit}</small></strong>
      {note && <p>{note}</p>}
      {children}
    </article>
  );
}

/** 제목이 있는 카드 한 장. 표, 목록, 설명을 안에 넣는다 */
export function Panel({ title, note, children }: { title: string; note?: string; children?: React.ReactNode }) {
  return (
    <article className="ad-card ad-panel">
      <header className="ad-card-head"><div><h2>{title}</h2>{note && <p>{note}</p>}</div></header>
      {children}
    </article>
  );
}

export default function AdminDashboard({ data, metrics, sys, reports, pageName, onOpen }: Props) {
  const [metric, setMetric] = useState<MetricKey>('visitors');
  const [hover, setHover] = useState<number | null>(null);
  const daily = data.daily;
  const info = METRICS.find(m => m[0] === metric)!;
  const stats = useMemo(() => {
    const values = daily.map(d => d[metric]);
    const max = Math.max(1, ...values);
    const peak = daily.reduce<Day | null>((best, d) => (!best || d[metric] > best[metric] ? d : best), null);
    const average = values.length ? Math.round(values.reduce((n, v) => n + v, 0) / values.length) : 0;
    return { values, max, peak, average };
  }, [daily, metric]);
  const yesterday = daily.length >= 2 ? daily[daily.length - 2].visitors : undefined;
  const change = delta(data.today.visitors, yesterday);
  const last7 = daily.slice(-7);
  const dayAverage = last7.length ? Math.round(last7.reduce((n, d) => n + d.visitors, 0) / last7.length) : null;
  const month = data.days === 30 ? data.range.visitors : metrics?.visitors30d;
  const deviceTotal = data.devices.reduce((n, d) => n + d.count, 0);
  const mobile = data.devices.find(d => d.device === 'mobile')?.count || 0;
  const mobileRate = deviceTotal ? mobile / deviceTotal : 0;
  const maxHour = Math.max(1, ...data.hours);
  const busiest = data.hours.indexOf(Math.max(...data.hours));
  const pages = data.pages.slice(0, 6);
  const maxPage = Math.max(1, ...pages.map(p => p.count));
  const referrers = data.referrers.slice(0, 6);
  const maxRef = Math.max(1, ...referrers.map(r => r.count));
  // 가로 눈금 글자는 막대가 많으면 띄엄띄엄 적는다
  const step = Math.max(1, Math.ceil(daily.length / 10));
  const shown = hover != null ? daily[hover] : null;

  return (
    <section className="ad" aria-label="대시보드">
      <div className="ad-kpis">
        <Kpi label="오늘 방문자" value={data.today.visitors} tone="var(--tone-web)" note={`조회 ${num(data.today.views)}회, 풀이 ${num(data.today.exams)}건`}
          badge={change == null ? null : { text: `어제보다 ${change >= 0 ? '+' : ''}${change}%`, up: change >= 0 }}>
          <Spark values={daily.slice(-14).map(d => d.visitors)} />
        </Kpi>
        <Kpi label="최근 7일 방문자" value={data.week.visitors} tone="var(--tone-exam)" note={dayAverage == null ? `조회 ${num(data.week.views)}회` : `하루 평균 ${num(dayAverage)}명, 조회 ${num(data.week.views)}회`} />
        <Kpi label="최근 30일 방문자" value={month} tone="var(--tone-cert)" note={data.days === 30 ? `조회 ${num(data.range.views)}회, 풀이 ${num(data.range.exams)}건` : '한 달 동안 한 번이라도 온 방문자'} />
        <Kpi label="누적 방문자" value={data.all.visitors} tone="var(--tone-interview)" note={`누적 조회 ${num(data.all.views)}회, 풀이 ${num(data.all.exams)}건`} />
      </div>

      <ul className="ad-strip" aria-label="지금 상태">
        <li><i className="ad-live" aria-hidden="true" /><span>지금 공부 중</span><b>{num(data.studying ?? data.active)}명</b></li>
        <li><span>오늘 처음 온 방문자</span><b>{num(data.newToday)}명</b><small>다시 온 방문자 {num(Math.max(0, data.today.visitors - data.newToday))}명</small></li>
        <li><span>가입 계정</span><b>{num(sys?.accounts?.total ?? metrics?.registeredAccounts)}개</b>{sys?.accounts && <small>최근 7일 가입 {num(sys.accounts.joined7d)}개</small>}</li>
        <li><span>처리 안 된 제보</span><b>{num(reports?.open ?? 0)}건</b>{!!reports?.open && <button type="button" className="ad-link" onClick={() => onOpen('reports')}>보러 가기</button>}</li>
      </ul>

      <div className="ad-grid">
        <article className="ad-card ad-chart">
          <header className="ad-card-head">
            <div>
              <h2>일별 {info[1]}</h2>
              <p>{shown ? `${shown.day}, ${num(shown[metric])}${info[2]}` : `최근 ${data.days}일, 하루 평균 ${num(stats.average)}${info[2]}${stats.peak ? `, 가장 많은 날 ${shortDay(stats.peak.day)} ${num(stats.peak[metric])}${info[2]}` : ''}`}</p>
            </div>
            <div className="ad-seg" role="group" aria-label="그래프에 볼 값">
              {METRICS.map(([key, name]) => <button key={key} type="button" aria-pressed={metric === key} className={metric === key ? 'on' : ''} onClick={() => setMetric(key)}>{name}</button>)}
            </div>
          </header>
          {daily.length ? (
            <div className="ad-bars" role="img" aria-label={`최근 ${data.days}일 일별 ${info[1]} 막대 그래프`}>
              <span className="ad-bars-max" aria-hidden="true">{num(stats.max)}</span>
              <div className="ad-bars-plot" onMouseLeave={() => setHover(null)}>
                {daily.map((d, i) => (
                  <div key={d.day} className={`ad-bar${hover === i ? ' on' : ''}${i === daily.length - 1 ? ' today' : ''}`} onMouseEnter={() => setHover(i)} title={`${d.day} ${num(d[metric])}${info[2]}`}>
                    <i style={{ height: `${Math.max(d[metric] > 0 ? 3 : 0, Math.round(d[metric] / stats.max * 100))}%` }} />
                    <span>{i === daily.length - 1 || (i % step === 0 && daily.length - 1 - i >= step) ? shortDay(d.day) : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : <p className="ad-empty">아직 기록이 없어요.</p>}
        </article>

        <article className="ad-card ad-device">
          <header className="ad-card-head"><div><h2>기기</h2><p>최근 {data.days}일 방문자</p></div></header>
          {deviceTotal ? (
            <div className="ad-donut-wrap">
              <svg className="ad-donut" viewBox="0 0 42 42" role="img" aria-label={`모바일 ${Math.round(mobileRate * 100)}퍼센트, PC ${100 - Math.round(mobileRate * 100)}퍼센트`}>
                <circle cx="21" cy="21" r="15.915" className="track" />
                <circle cx="21" cy="21" r="15.915" className="value" strokeDasharray={`${mobileRate * 100} ${100 - mobileRate * 100}`} strokeDashoffset="25" />
                <text x="21" y="20.5" textAnchor="middle">{Math.round(mobileRate * 100)}%</text>
                <text x="21" y="26" textAnchor="middle" className="sub">모바일</text>
              </svg>
              <dl>
                <div><dt><i className="m" />모바일</dt><dd>{num(mobile)}명</dd></div>
                <div><dt><i className="p" />PC</dt><dd>{num(deviceTotal - mobile)}명</dd></div>
              </dl>
            </div>
          ) : <p className="ad-empty">아직 기록이 없어요.</p>}
        </article>

        <article className="ad-card ad-hours">
          <header className="ad-card-head"><div><h2>시간대별 열람</h2><p>{maxHour > 1 || data.hours[busiest] > 0 ? `한국 시간, 가장 붐비는 때 ${busiest}시` : '한국 시간'}</p></div></header>
          <div className="ad-hour-plot" role="img" aria-label="0시부터 23시까지 시간대별 열람 횟수">
            {data.hours.map((n, h) => (
              <div key={h} className={h === busiest && n > 0 ? 'peak' : ''} title={`${h}시 ${num(n)}회`}>
                <i style={{ height: `${Math.max(n > 0 ? 4 : 0, Math.round(n / maxHour * 100))}%` }} />
                <span>{h % 6 === 0 ? h : ''}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="ad-card ad-list">
          <header className="ad-card-head"><div><h2>많이 본 페이지</h2><p>최근 {data.days}일 조회</p></div><button type="button" className="ad-link" onClick={() => onOpen('visitors')}>전체 보기</button></header>
          {pages.length ? <ol>
            {pages.map(p => <li key={p.path}><span className="ad-row-bar" style={{ width: `${Math.round(p.count / maxPage * 100)}%` }} /><span className="ad-row-name">{pageName(p.path)}</span><b>{num(p.count)}</b></li>)}
          </ol> : <p className="ad-empty">아직 기록이 없어요.</p>}
        </article>

        <article className="ad-card ad-list">
          <header className="ad-card-head"><div><h2>유입 경로</h2><p>다른 사이트에서 들어온 횟수</p></div><button type="button" className="ad-link" onClick={() => onOpen('visitors')}>전체 보기</button></header>
          {referrers.length ? <ol>
            {referrers.map(r => <li key={r.referrer}><span className="ad-row-bar" style={{ width: `${Math.round(r.count / maxRef * 100)}%` }} /><span className="ad-row-name">{r.referrer}</span><b>{num(r.count)}</b></li>)}
          </ol> : <p className="ad-empty">다른 사이트에서 들어온 기록이 아직 없어요.</p>}
        </article>
      </div>
    </section>
  );
}
