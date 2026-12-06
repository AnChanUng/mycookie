import { useEffect, useState } from 'react';
import { REELS_PROFILE, nextReelAt, publishedReels, reelLabel } from '../data/interviewReels';
import LineIcon from './LineIcon';
import './HomeReels.css';

// 홈 맨 아래 "6시 면접 퀴즈" 띠. 인스타그램에 올린 신입 백엔드 면접 퀴즈 릴스가 오른쪽으로 끝없이 흐른다.
// 인스타 임베드나 외부 스크립트 없이 저장소의 작은 썸네일과 링크만 쓴다(보안 헤더와 첫 화면 무게를 그대로 둔다).
// 같은 목록을 두 번 이어 붙이고 절반만큼 옮기는 CSS 애니메이션이라 끊김이 없다. 마우스를 올리면 멈추고, 움직임 줄이기 설정이면 멈춘 채 옆으로 넘겨 본다
const MIN_CARDS = 8; // 띠 절반을 채울 최소 카드 수. 편이 적으면 목록을 되풀이한다

export default function HomeReels() {
  const [reels, setReels] = useState(() => publishedReels());
  // 다음 편 게시 시각이 되면 목록을 다시 골라, 화면을 띄워 둔 채로도 오후 6시에 새 카드가 나타난다
  useEffect(() => {
    const at = nextReelAt();
    if (at === null) return undefined;
    const id = setTimeout(() => setReels(publishedReels()), Math.min(at - Date.now() + 1000, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [reels]);
  if (!reels.length) return null;
  const half = [];
  while (half.length < Math.max(MIN_CARDS, reels.length)) half.push(...reels);
  const row = copy => half.map((r, i) => <ReelCard key={`${copy}${i}-${r.id}`} reel={r} hidden={copy !== '' || i >= reels.length} />);

  return <section className="mn-section rl" aria-labelledby="rl-title">
    <div className="mn-section-head">
      <h2 id="rl-title">6시 면접 퀴즈</h2>
      <span className="mn-note">매일 저녁 6시, 인스타그램 릴스로 신입 백엔드 면접 문제를 풀어요</span>
      <a href={REELS_PROFILE} target="_blank" rel="noopener noreferrer" className="mn-section-more">인스타그램에서 보기 <LineIcon name="chevron" size={14} /></a>
    </div>
    <div className="rl-band">
      <div className="rl-track">
        <ul className="rl-row">{row('')}</ul>
        <ul className="rl-row" aria-hidden="true">{row('c')}</ul>
      </div>
    </div>
  </section>;
}

// 되풀이한 카드는 화면 읽기와 탭 이동에서 빼서 같은 릴스가 여러 번 읽히지 않게 한다
function ReelCard({ reel, hidden }) {
  const href = reel.url || REELS_PROFILE;
  return <li className="rl-item">
    <a className="rl-card" href={href} target="_blank" rel="noopener noreferrer" tabIndex={hidden ? -1 : undefined} aria-hidden={hidden || undefined}>
      <img className="rl-cover" src={reel.cover} alt="" width="108" height="192" loading="lazy" decoding="async" />
      <span className="rl-text">
        <span className="rl-label">{reelLabel(reel)}</span>
        <b className="rl-title">{reel.title}</b>
        <span className="rl-go">릴스 보기 <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2h6v6M10 2 3 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      </span>
    </a>
  </li>;
}
