import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchLive } from '../reelsApi';
import LineIcon from '../components/LineIcon';
import { REELS_PROFILE, REEL_SORTS, mergeReels, onInstagram, publishedReels, reelEmbedUrl, sortReels, totalViews, viewLabel } from '../data/interviewReels';
import './Shorts.css';

// Shorts 모아 보기(/shorts). 인스타그램에 올린 신입 백엔드 면접 릴스를 사이트 안에서 한 번에 본다.
// 서버가 인스타그램에서 읽어 둔 목록(GET /reels)에 있는 편만 인스타그램 공식 재생기로 늘어놓아, 누르면 그 자리에서 재생된다.
// 휴대폰 화면을 그대로 옮긴 듯한 재생기 대신, 영상 부분만 잘라 낸 세로 포스터를 격자로 늘어놓는다.
// 맨 위에는 조회수 1~3등을 가로 카드로 두고, 나머지 편은 아래 격자에 둔다. 격자의 정렬(?sort=views, old)은 주소에 남아 그대로 공유할 수 있다.
// 제목과 썸네일은 재생기 안의 것을 그대로 보여 준다(저장소에 미리 적어 둔 제목은 실제로 올린 편과 다를 수 있어 쓰지 않는다).
// 조회수는 서버가 한 시간마다 받아 둔 숫자다

// 인스타그램 재생기에서 영상만 보이게 자른다. 재생기는 머리 줄(프로필) 아래에 4:5 칸을 두고 세로(9:16) 영상을 가운데에 놓는다.
// 그래서 재생기를 포스터보다 넓게 그리고(영상 폭 = 칸 높이 x 9/16), 머리 줄과 양옆 검은 띠만큼 밀어서 포스터 밖으로 보낸다
const EMBED_HEAD = 54;
const MEDIA_RATIO = 1.25;
const VIDEO_SHARE = (MEDIA_RATIO * 9) / 16;
function ReelPoster({ reel, eager = false }: { reel; eager?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(200);
  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth || 200));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const inner = Math.round(width / VIDEO_SHARE);
  return <div ref={box} className="sh-poster">
    <iframe src={reelEmbedUrl(reel)} title="면접 Shorts 인스타그램 릴스" width={inner} height={Math.round(inner * MEDIA_RATIO) + 260}
      style={{ left: -Math.round((inner - width) / 2), top: -EMBED_HEAD }} scrolling="no" loading={eager ? 'eager' : 'lazy'}
      allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowFullScreen />
  </div>;
}
const dayOf = (iso: string) => {
  const d = new Date(Date.parse(iso) + 9 * 3600 * 1000);
  return Number.isFinite(d.getTime()) ? `${d.getUTCMonth() + 1}.${d.getUTCDate()}` : '';
};

const PLACES = ['1등', '2등', '3등'];
export default function ShortsPage() {
  const [params, setParams] = useSearchParams();
  // items가 null이면 아직 받는 중, failed면 서버가 답하지 않은 것이다. at은 받은 시각(게시 시각이 지난 편만 고르는 기준)
  const [live, setLive] = useState<{ items; failed: boolean; at: number }>({ items: null, failed: false, at: 0 });
  useEffect(() => {
    let alive = true;
    fetchLive().then(items => { if (alive) setLive(items === null ? { items: null, failed: true, at: Date.now() } : { items, failed: false, at: Date.now() }); });
    return () => { alive = false; };
  }, []);
  const all = useMemo(() => (live.items === null ? [] : onInstagram(publishedReels(live.at, mergeReels(live.items), { needUrl: true }), live.items)), [live]);
  const sort = REEL_SORTS.some(s => s.key === params.get('sort')) ? params.get('sort') : 'new';
  // 시상대: 조회수 1~3등. 조회수를 받은 편이 세 편 이상일 때만 세우고, 아래 목록에는 나머지 편만 둔다
  const podium = useMemo(() => {
    const ranked = sortReels(all.filter(r => viewLabel(r.views)), 'views').slice(0, 3);
    return ranked.length === 3 ? ranked : [];
  }, [all]);
  const rest = useMemo(() => sortReels(all.filter(r => !podium.includes(r)), sort), [all, sort, podium]);
  // 기본값(최신순)은 주소에서 지운다
  const pick = (key: string) => {
    const next = new URLSearchParams(params);
    if (key === 'new') next.delete('sort'); else next.set('sort', key);
    setParams(next, { replace: true });
  };

  const total = viewLabel(totalViews(all));
  return <div className="sh">
    <header className="sh-head">
      <div>
        <h1>면접 Shorts</h1>
        <p>신입 백엔드 면접 질문을 1분 영상으로 정리했어요. 누르면 바로 재생돼요.</p>
      </div>
      {all.length > 0 && <ul className="sh-stats" aria-label="요약">
        <li><b>{all.length}</b><small>올라온 편</small></li>
        {total && <li><b>{total.replace('조회수 ', '')}</b><small>누적 조회수</small></li>}
        <li><a className="ds-btn ds-btn--secondary ds-btn--sm" href={REELS_PROFILE} target="_blank" rel="noopener noreferrer">인스타그램 <LineIcon name="chevron" size={12} /></a></li>
      </ul>}
    </header>

    {live.items === null && !live.failed && <p className="sh-empty" role="status">Shorts를 불러오는 중이에요.</p>}
    {live.failed && <p className="sh-empty">지금은 Shorts를 불러오지 못했어요. <a href={REELS_PROFILE} target="_blank" rel="noopener noreferrer">인스타그램에서 보기</a></p>}
    {live.items !== null && !all.length && <p className="sh-empty">아직 올라온 Shorts가 없어요.</p>}

    {podium.length > 0 && <section className="sh-top" aria-labelledby="sh-top-title">
      <h2 id="sh-top-title">조회수 TOP 3</h2>
      <ol>
        {podium.map((r, i) => <li key={r.id} className={`sh-top-card sh-top-card--${i + 1}`}>
          <ReelPoster reel={r} eager />
          <div className="sh-top-info">
            <span className="sh-medal" aria-label={PLACES[i]}>{i + 1}</span>
            <b>{viewLabel(r.views)}</b>
            <small>{dayOf(r.publishAt)} 게시</small>
            <a href={r.url} target="_blank" rel="noopener noreferrer">인스타그램에서 보기 <LineIcon name="chevron" size={12} /></a>
          </div>
        </li>)}
      </ol>
    </section>}

    {rest.length > 0 && <section aria-labelledby="sh-rest-title">
      <div className="sh-toolbar">
        <h2 id="sh-rest-title">{podium.length ? '다른 Shorts' : '모든 Shorts'}</h2>
        <div className="sh-sorts" role="group" aria-label="정렬">
          {REEL_SORTS.map(s => <button key={s.key} type="button" className={s.key === sort ? 'on' : ''} aria-pressed={s.key === sort} onClick={() => pick(s.key)}>{s.label}</button>)}
        </div>
      </div>
      <ul className="sh-grid">
        {rest.map((r, i) => <li key={r.id}>
          <ReelPoster reel={r} />
          <span className="sh-views">
            {sort === 'views' && viewLabel(r.views) && <b className="sh-rank">{podium.length + i + 1}등</b>}
            {viewLabel(r.views) && <><LineIcon name="play" size={12} />{viewLabel(r.views)}</>}
            <time dateTime={r.publishAt}>{dayOf(r.publishAt)}</time>
          </span>
        </li>)}
      </ul>
    </section>}
  </div>;
}
