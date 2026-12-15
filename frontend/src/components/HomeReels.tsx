import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { REELS_PROFILE, mergeReels, nextReelAt, publishedReels, reelLabel, viewLabel } from '../data/interviewReels';
import LineIcon from './LineIcon';
import './HomeReels.css';

// 홈 맨 아래 "Shorts" 줄. 인스타그램에 올린 신입 백엔드 면접 퀴즈 릴스를 사이트 안에서 바로 보여 준다.
// 편마다 저장소의 세로 표지(public/reels/)를 같은 크기 카드로 늘어놓고, 누르면 그 편의 인스타그램 릴스가 새 탭으로 열린다.
// 예전에는 인스타그램 재생기(iframe)를 띄웠는데, 지워진 게시물이 빈 칸으로 보이고 카드 높이가 제각각이라 표지 카드로 바꿨다.
// 주소가 아직 없는 편은 프로필 릴스 목록을 연다.
// 서버가 인스타그램에서 10분마다 읽어 둔 새 릴스(GET /reels)를 저장소 목록과 합쳐, 올리기만 하면 주소를 적지 않아도 맨 왼쪽에 뜬다.
// 서버가 꺼져 있거나 늦으면 저장소 목록만으로 그린다(실패는 null). 동시에 그려진 곳끼리는 진행 중인 요청 하나만 나눠 쓰고,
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
  // 주소가 아직 없는 편(썸네일 카드)은 서버가 실패했을 때(down)만 보여 준다. 서버를 기다리는 동안과 서버가 답한 뒤에는
  // 주소가 생긴 편만 재생기로 보여, 오후 6시 공개 직후 카드 하나만 재생기들 사이에 섞여 보이지 않게 한다
  const [live, setLive] = useState(() => ({ list: mergeReels(), down: false }));
  const [now, setNow] = useState(Date.now);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchLive().then(items => {
      if (!alive) return;
      setLive(prev => (items === null ? { ...prev, down: true } : { list: mergeReels(items), down: false }));
      setNow(Date.now());
    });
    return () => { alive = false; };
  }, [tick]);
  // 화면을 띄워 둔 채로도 새 편이 나타나게 다시 묻는다: 다음 편 공개 시각이 되면, 그리고 막 공개됐는데
  // 서버가 아직 주소를 못 받은 편이 있으면 5분 뒤에(서버는 10분마다 인스타그램을 읽는다)
  useEffect(() => {
    const recent = r => !r.url && Date.parse(r.publishAt) <= now && now - Date.parse(r.publishAt) < 3600_000;
    const waiting = !live.down && live.list.some(recent);
    const at = nextReelAt(now, live.list);
    const delays = [waiting ? 5 * 60_000 : null, at === null ? null : at - now + 1000].filter(v => v !== null);
    if (!delays.length) return undefined;
    const id = setTimeout(() => setTick(t => t + 1), Math.min(Math.max(Math.min(...delays), 1000), 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [now, live]);
  const reels = publishedReels(now, live.list, { needUrl: !live.down });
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
        <ReelCard reel={r} />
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

// 표지 카드: 세로 표지, 편 이름, 제목. 누르면 그 편의 릴스(주소가 없으면 프로필 릴스 목록)가 새 탭으로 열린다
function ReelCard({ reel }: { reel? }) {
  return <a className="rl-card" href={reel.url || REELS_PROFILE} target="_blank" rel="noopener noreferrer">
    <img className="rl-cover" src={reel.cover} alt="" width="216" height="384" loading="lazy" decoding="async" />
    <span className="rl-label">{reelLabel(reel)}</span>
    <b className="rl-title">{reel.title}</b>
  </a>;
}
