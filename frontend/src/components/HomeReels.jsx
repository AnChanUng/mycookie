import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { REELS_PROFILE, mergeReels, nextReelAt, publishedReels, reelEmbedUrl, reelLabel, viewLabel } from '../data/interviewReels';
import LineIcon from './LineIcon';
import './HomeReels.css';

// 홈 맨 아래 "Shorts" 줄. 인스타그램에 올린 신입 백엔드 면접 퀴즈 릴스를 사이트 안에서 바로 보여 준다.
// 게시된 편은 카드 자리에 인스타그램 공식 재생기(iframe)를 그대로 띄워, 누르면 그 자리에서 재생된다(영상은 인스타그램 재생기 안에서 재생).
// 재생기는 화면 가까이 왔을 때만 불러와(loading="lazy") 첫 화면 무게를 그대로 둔다. 주소가 아직 없는 편은 썸네일 카드로 프로필 릴스 목록을 연다.
// 서버가 인스타그램에서 10분마다 읽어 둔 새 릴스(GET /reels)를 저장소 목록과 합쳐, 올리기만 하면 주소를 적지 않아도 맨 왼쪽에 뜬다.
// 서버가 꺼져 있거나 늦으면 저장소 목록만으로 그린다. 동시에 그려진 곳끼리는 진행 중인 요청 하나만 나눠 쓰고, 끝나면 비워
// 홈에 다시 들어올 때마다 새로 묻는다(실패나 시간 초과가 굳어 버리지 않게)
let inFlight = null;
const fetchLive = () => (inFlight ||= api.get('/reels', { timeout: 8000 })
  .then(({ data }) => data?.items || [])
  .catch(() => [])
  .finally(() => { inFlight = null; }));
export default function HomeReels() {
  const [list, setList] = useState(() => mergeReels());
  const [reels, setReels] = useState(() => publishedReels(Date.now(), list));
  useEffect(() => {
    let alive = true;
    fetchLive().then(items => {
      if (!alive || !items.length) return;
      const merged = mergeReels(items);
      setList(merged);
      setReels(publishedReels(Date.now(), merged));
    });
    return () => { alive = false; };
  }, []);
  // 다음 편 게시 시각이 되면 목록을 다시 골라, 화면을 띄워 둔 채로도 오후 6시에 새 카드가 나타난다
  useEffect(() => {
    const at = nextReelAt(Date.now(), list);
    if (at === null) return undefined;
    const id = setTimeout(() => setReels(publishedReels(Date.now(), list)), Math.min(at - Date.now() + 1000, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [reels, list]);
  if (!reels.length) return null;

  return <section className="mn-section rl" aria-labelledby="rl-title">
    <div className="mn-section-head">
      <h2 id="rl-title">Shorts</h2>
      <span className="mn-note">신입 백엔드 면접</span>
      <a href={REELS_PROFILE} target="_blank" rel="noopener noreferrer" className="mn-section-more">인스타그램에서 보기 <LineIcon name="chevron" size={14} /></a>
    </div>
    <ul className="rl-shelf">
      {reels.map(r => <li key={r.id} className="rl-item">
        {reelEmbedUrl(r) ? <ReelEmbed reel={r} /> : <ReelCard reel={r} />}
        {viewLabel(r.views) && <span className="rl-views"><LineIcon name="play" size={12} />{viewLabel(r.views)}</span>}
        {r.practice && <Link className="rl-practice" to={`/search?q=${encodeURIComponent(r.practice)}`}>이 문제 풀어 보기 <LineIcon name="chevron" size={14} /></Link>}
      </li>)}
    </ul>
  </section>;
}

// 인스타그램 공식 재생기. 재생기 아래쪽 좋아요, 댓글 칸은 잘라 영상까지만 보이게 한다
function ReelEmbed({ reel }) {
  return <div className="rl-embed">
    <iframe src={reelEmbedUrl(reel)} title={`${reel.title || '면접 퀴즈'} 인스타그램 릴스`} width="326" height="900" loading="lazy"
      allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowFullScreen />
  </div>;
}

// 아직 주소가 없는 편: 썸네일과 제목만 보이고 누르면 프로필 릴스 목록이 새 탭으로 열린다
function ReelCard({ reel }) {
  return <a className="rl-card" href={reel.url || REELS_PROFILE} target="_blank" rel="noopener noreferrer">
    <img className="rl-cover" src={reel.cover} alt="" width="216" height="384" loading="lazy" decoding="async" />
    <span className="rl-label">{reelLabel(reel)}</span>
    <b className="rl-title">{reel.title}</b>
  </a>;
}
