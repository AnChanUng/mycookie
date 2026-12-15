import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { EMBED_ORIGIN, REELS_PROFILE, embedHeightFrom, estimateEmbedHeight, mergeReels, nextReelAt, onInstagram, publishedReels, reelEmbedUrl, reelLabel, viewLabel } from '../data/interviewReels';
import LineIcon from './LineIcon';
import './HomeReels.css';

// 홈 맨 아래 "Shorts" 줄. 인스타그램에 올린 신입 백엔드 면접 퀴즈 릴스를 사이트 안에서 바로 보여 준다.
// 게시된 편은 카드 자리에 인스타그램 공식 재생기(iframe)를 그대로 띄워, 누르면 그 자리에서 재생된다(영상은 인스타그램 재생기 안에서 재생).
// 재생기는 화면 가까이 왔을 때만 불러와(loading="lazy") 첫 화면 무게를 그대로 둔다. 주소가 아직 없는 편은 썸네일 카드로 프로필 릴스 목록을 연다.
// 서버가 인스타그램에서 10분마다 읽어 둔 새 릴스(GET /reels)를 저장소 목록과 합쳐, 올리기만 하면 주소를 적지 않아도 맨 왼쪽에 뜬다.
// 실패는 null이다. 동시에 그려진 곳끼리는 진행 중인 요청 하나만 나눠 쓰고,
// 끝나면 비워 홈에 다시 들어올 때마다 새로 묻는다(실패나 시간 초과가 굳어 버리지 않게)
let inFlight = null;
const fetchLive = () => (inFlight ||= api.get('/reels', { timeout: 8000 })
  .then(({ data }) => data?.items || [])
  .catch(() => null)
  .finally(() => { inFlight = null; }));
// 한 번에 보이는 너비를 한 쪽으로 쳐서 전체 쪽 수와 지금 쪽을 센다. 끝까지 넘겼으면 마지막 쪽이다
function pageOf(list) {
  const view = list.clientWidth || 1;
  const pages = Math.max(1, Math.ceil((list.scrollWidth - 1) / view));
  const atEnd = list.scrollLeft + view >= list.scrollWidth - 1;
  return { pages, page: atEnd ? pages - 1 : Math.min(pages - 1, Math.round(list.scrollLeft / view)) };
}

export default function HomeReels() {
  // 인스타그램이 지금 돌려주는 편(서버의 GET /reels)만 재생기로 보여 준다. 인스타그램에서 지우거나 보관(숨김)한 편은
  // 서버 목록에서 빠지므로 저장소에 주소가 적혀 있어도 띄우지 않는다(지운 편이 빈 재생기로 보이지도 않는다).
  // 서버가 답하기 전에는 줄을 그리지 않아(items가 null) 숨긴 편이 잠깐 비치지 않게 하고,
  // 서버가 실패하면 마지막으로 받은 목록을 그대로 둔다(한 번도 못 받았으면 줄을 그리지 않는다)
  const [live, setLive] = useState(() => ({ list: mergeReels(), items: null }));
  const [now, setNow] = useState(Date.now);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchLive().then(items => {
      if (!alive) return;
      if (items !== null) setLive({ list: mergeReels(items), items });
      setNow(Date.now());
    });
    return () => { alive = false; };
  }, [tick]);
  // 화면을 띄워 둔 채로도 새 편이 나타나게 다시 묻는다: 다음 편 공개 시각이 되면, 그리고 막 공개됐는데
  // 서버가 아직 주소를 못 받은 편이 있으면 5분 뒤에(서버는 10분마다 인스타그램을 읽는다)
  useEffect(() => {
    const recent = r => !r.url && Date.parse(r.publishAt) <= now && now - Date.parse(r.publishAt) < 3600_000;
    const waiting = live.items !== null && live.list.some(recent);
    const at = nextReelAt(now, live.list);
    const delays = [waiting ? 5 * 60_000 : null, at === null ? null : at - now + 1000].filter(v => v !== null);
    if (!delays.length) return undefined;
    const id = setTimeout(() => setTick(t => t + 1), Math.min(Math.max(Math.min(...delays), 1000), 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [now, live]);
  const reels = live.items === null ? [] : onInstagram(publishedReels(now, live.list, { needUrl: true }), live.items);
  const shelf = useRef(null);
  // previous, next: 그쪽으로 더 넘길 것이 있는지. pages, page: 한 번에 보이는 만큼을 한 쪽으로 쳤을 때 전체 쪽 수와 지금 쪽(위의 점에 쓴다)
  const [edges, setEdges] = useState({ previous: false, next: false, pages: 1, page: 0 });
  useEffect(() => {
    const list = shelf.current;
    if (!list) return undefined;
    const measure = () => setEdges({
      previous: list.scrollLeft > 1,
      next: list.scrollLeft + list.clientWidth < list.scrollWidth - 1,
      ...pageOf(list),
    });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener('scroll', measure);
    };
  }, [reels.length]);

  // 점을 누르면 그 쪽으로 간다
  function goPage(page) {
    const list = shelf.current;
    list.scrollTo({ left: page * list.clientWidth });
  }

  function moveShelf(direction) {
    const list = shelf.current;
    const cards = list.children;
    if (cards.length < 2) return;
    const step = cards[1].offsetLeft - cards[0].offsetLeft;
    const visible = Math.max(1, Math.floor(list.clientWidth / step));
    list.scrollBy({ left: direction * visible * step });
  }

  if (!reels.length) return null;

  return <section className="mn-section rl" aria-labelledby="rl-title">
    <div className="mn-section-head">
      <h2 id="rl-title">Shorts</h2>
      <span className="mn-note">신입 백엔드 면접</span>
      {/* 몇 쪽이 있고 지금 어디인지 보여 주는 점(제목 줄 오른쪽, 더 보기 앞). 한 쪽에 다 보이면 그리지 않는다 */}
      {edges.pages > 1 && <div className="rl-dots" role="group" aria-label="Shorts 쪽 고르기">
        {Array.from({ length: edges.pages }, (_, i) => <button key={i} type="button" className="rl-dot" aria-label={`${i + 1}번째 쪽, 전체 ${edges.pages}쪽`}
          aria-current={i === edges.page ? 'true' : undefined} onClick={() => goPage(i)} />)}
      </div>}
      <a href={REELS_PROFILE} target="_blank" rel="noopener noreferrer" className="mn-section-more">인스타그램에서 보기 <LineIcon name="chevron" size={14} /></a>
    </div>
    <div className={`rl-carousel${edges.previous ? ' has-previous' : ''}${edges.next ? ' has-next' : ''}`}>
    <ul ref={shelf} className="rl-shelf">
      {reels.map(r => <li key={r.id} className="rl-item">
        {reelEmbedUrl(r) ? <ReelEmbed reel={r} /> : <ReelCard reel={r} />}
        {viewLabel(r.views) && <span className="rl-views"><LineIcon name="play" size={12} />{viewLabel(r.views)}</span>}
        {r.practice && <Link className="rl-practice" to={`/search?q=${encodeURIComponent(r.practice)}`}>이 문제 풀어 보기 <LineIcon name="chevron" size={14} /></Link>}
      </li>)}
    </ul>
    {edges.previous && <button type="button" className="rl-arrow rl-arrow--previous"
      aria-label="이전 Shorts 보기" onClick={() => moveShelf(-1)}><LineIcon name="chevron" size={22} /></button>}
    {edges.next && <button type="button" className="rl-arrow rl-arrow--next"
      aria-label="다음 Shorts 보기" onClick={() => moveShelf(1)}><LineIcon name="chevron" size={22} /></button>}
    </div>
  </section>;
}

// 인스타그램 공식 재생기. 높이를 고정하면 내용(좋아요 줄)이 잘리거나 재생기 안에 스크롤 막대가 생겨,
// 재생기가 부모 창에 보내는 높이 알림(MEASURE, 인스타그램 embed.js가 쓰는 것과 같은 메시지)에 맞춰 iframe 높이를 바꾼다.
// 알림이 오기 전이나 오지 않을 때는 카드 너비로 어림한 높이를 쓴다(estimateEmbedHeight)
// 재생기를 카드보다 넓게 그린 뒤 이 비율로 줄여 보여 준다(재생기가 326px보다 좁으면 잘리기 때문에 카드만 작게 한다)
const SCALE = 0.72;
function ReelEmbed({ reel }: { reel? }) {
  const box = useRef(null);
  const frame = useRef(null);
  const [width, setWidth] = useState(326);
  const [measured, setMeasured] = useState(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth || 326));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const onMessage = event => {
      if (event.origin !== EMBED_ORIGIN || event.source !== frame.current?.contentWindow) return;
      const height = embedHeightFrom(event.data);
      if (height) setMeasured(height);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  const inner = Math.round(width / SCALE);
  const height = measured ?? estimateEmbedHeight(inner);
  return <div ref={box} className="rl-embed" style={{ height: Math.ceil(height * SCALE) }}>
    <iframe ref={frame} src={reelEmbedUrl(reel)} title={`${reel.title || '면접 퀴즈'} 인스타그램 릴스`} width={inner} height={height}
      style={{ width: inner, height, transform: `scale(${SCALE})` }} scrolling="no" loading="lazy"
      allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowFullScreen />
  </div>;
}

// 아직 주소가 없는 편: 썸네일과 제목만 보이고 누르면 프로필 릴스 목록이 새 탭으로 열린다
function ReelCard({ reel }: { reel? }) {
  return <a className="rl-card" href={reel.url || REELS_PROFILE} target="_blank" rel="noopener noreferrer">
    <img className="rl-cover" src={reel.cover} alt="" width="216" height="384" loading="lazy" decoding="async" />
    <span className="rl-label">{reelLabel(reel)}</span>
    <b className="rl-title">{reel.title}</b>
  </a>;
}
