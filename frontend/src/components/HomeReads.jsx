import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { CHANGELOG } from '../data/changelog';
import { addToShelf, loadShelf, toggleShelf } from '../techBlogShelf';
import LineIcon from './LineIcon';
import './HomeReads.css';

// 첫 화면의 소식: 흐르는 소식 띠(HomeTicker)는 나의쿠키 소식(패치노트)만, "이번 주 읽을거리"(HomeReads)는 기업 기술블로그 새 글만 보여 준다.
// 같은 글이 두 번 나오지 않게 역할을 나눈다. 읽을거리는 기술블로그(/tech-blogs)가 매일 모으는 글에서 뉴스룸 글을 빼고 개발 글만 고른다.
// 글을 열면 "읽은 글", 책갈피를 누르면 "나중에 읽기"에 담겨 기술블로그 화면과 같은 기록을 쓴다
const TONES = ['var(--tone-web)', 'var(--tone-exam)', 'var(--tone-interview)', 'var(--tone-ai)', 'var(--tone-aptitude)', 'var(--tone-cert)', 'var(--tone-news)'];
const toneOf = name => TONES[[...String(name)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TONES.length];
const isDevPost = item => item?.url && item?.title && !/뉴스룸|newsroom/i.test(item.source || '');
const shortDate = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일`; };

let shared = null; // 띠와 읽을거리가 한 번만 불러오게 같은 요청을 나눠 쓴다
function loadPosts() {
  if (!shared) {
    shared = api.get('/news', { params: { page: 0, kind: 'tech' }, timeout: 15000 })
      .then(({ data }) => (data?.items || []).filter(isDevPost))
      .catch(() => []);
  }
  return shared;
}

function usePosts() {
  const [posts, setPosts] = useState(null);
  useEffect(() => {
    let alive = true;
    loadPosts().then(list => { if (alive) setPosts(list); });
    return () => { alive = false; };
  }, []);
  return posts;
}

const TICKER_COUNT = 8;

/** 히어로 아래 흐르는 소식 띠: 최근 패치노트(버전과 제목). 누르면 패치노트로 간다. 마우스를 올리면 멈춘다 */
export function HomeTicker() {
  const entries = CHANGELOG.flatMap(y => y.months).filter(m => m.title).slice(0, TICKER_COUNT)
    .map(m => ({ key: `${m.version || ''}${m.month}${m.title}`, label: m.version ? `v${m.version}` : `${m.month}월`, text: m.title }));
  if (entries.length < 2) return null;
  const row = copy => entries.map(e => <Link key={`${copy}${e.key}`} to="/changelog" className="rd-tick" tabIndex={copy ? -1 : undefined}><em>{e.label}</em>{e.text}</Link>);
  return <div className="rd-ticker" role="region" aria-label="새 소식">
    <div className="rd-track">{row('')}<span className="rd-copy" aria-hidden="true">{row('c')}</span></div>
  </div>;
}

// 회사 이름과 색으로 만든 타일을 먼저 깔고, 대표 이미지가 다 불러와지면 그 위에 서서히 띄운다.
// 이미지 서버가 응답하지 않거나 늦어도 빈 회색 칸 대신 타일이 보인다. 불러오기에 실패하면 이미지를 뺀다
function Thumb({ post, big }) {
  const [state, setState] = useState('wait'); // wait, ready, broken
  const tone = { '--tone': toneOf(post.company) };
  const photo = post.imageUrl && state !== 'broken';
  const ready = photo && state === 'ready';
  return <span className={`rd-thumb${big ? ' big' : ''}${ready ? ' has-img' : ''}`} style={tone} aria-hidden="true">
    <span className="rd-thumb-deco" />
    <b>{post.company}</b>
    <small>{post.source}</small>
    {photo && <img src={post.imageUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onLoad={e => setState(e.currentTarget.naturalWidth > 1 ? 'ready' : 'broken')} onError={() => setState('broken')} />}
    {big && ready && <span className="rd-thumb-badge">{post.company}</span>}
  </span>;
}

/** "이번 주 읽을거리": 가장 새 글 하나를 크게, 다음 네 글은 목록으로 */
export default function HomeReads() {
  const posts = usePosts();
  const [saved, setSaved] = useState(() => new Set(loadShelf('saved').map(a => a.url)));
  if (!posts || posts.length < 3) return null;
  const [first, ...rest] = posts.slice(0, 5);
  const toggle = post => setSaved(new Set(toggleShelf('saved', post).map(a => a.url)));
  const open = post => addToShelf('read', post);

  return <section className="mn-section rd" aria-labelledby="rd-title">
    <div className="mn-section-head">
      <h2 id="rd-title">이번 주 읽을거리</h2>
      <span className="mn-note">기업 기술블로그 새 글</span>
      <Link to="/tech-blogs" className="mn-section-more">전체 보기 <LineIcon name="chevron" size={14} /></Link>
    </div>
    <div className="rd-grid">
      <a className="rd-feature" href={first.url} target="_blank" rel="noopener noreferrer" onClick={() => open(first)}>
        <Thumb post={first} big />
        <span className="rd-meta">{first.source}<i />{shortDate(first.publishedAt)}</span>
        <b className="rd-title">{first.title}</b>
        {first.summary && <small className="rd-summary">{first.summary}</small>}
      </a>
      <ul className="rd-list">
        {rest.map(post => <li key={post.url} className="rd-row">
          <a href={post.url} target="_blank" rel="noopener noreferrer" onClick={() => open(post)}>
            <Thumb post={post} />
            <span className="rd-row-text">
              <span className="rd-meta">{post.company}<i />{shortDate(post.publishedAt)}</span>
              <b className="rd-title">{post.title}</b>
            </span>
          </a>
          <button type="button" className={`rd-save${saved.has(post.url) ? ' on' : ''}`} aria-pressed={saved.has(post.url)}
            aria-label={saved.has(post.url) ? '나중에 읽기에서 빼기' : '나중에 읽기에 담기'} onClick={() => toggle(post)}>
            <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3h10v14l-5-3.5L5 17z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>
          </button>
        </li>)}
      </ul>
    </div>
  </section>;
}
