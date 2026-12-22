import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { CHANGELOG } from '../data/changelog';
import { addToShelf, loadShelf, toggleShelf } from '../techBlogShelf';
import type { NewsArticle } from '../types/news';
import LineIcon from './LineIcon';
import './HomeReads.css';

// 첫 화면의 읽을거리: 흐르는 소식 띠(HomeTicker)와 "이번 주 읽을거리"(HomeReads).
// 기업 기술블로그(/tech-blogs)가 매일 모으는 새 글을 쓴다. 뉴스룸 글은 빼고 개발 글만 고른다.
// 이번 주 읽을거리는 매주 LLM이 지난 일주일 글에서 골라 둔 추천(GET /news/picks)을 한 줄 이유와 함께 먼저 쓰고, 추천이 없으면 최신 글을 쓴다.
// 글을 열면 "읽은 글", 책갈피를 누르면 "나중에 읽기"에 담겨 기술블로그 화면과 같은 기록을 쓴다
const TONES = ['var(--tone-web)', 'var(--tone-exam)', 'var(--tone-interview)', 'var(--tone-ai)', 'var(--tone-aptitude)', 'var(--tone-cert)', 'var(--tone-news)'];
const toneOf = (name: string) => TONES[[...String(name)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TONES.length];
const isDevPost = (item?: NewsArticle | null) => item?.url && item?.title && !/뉴스룸|newsroom/i.test(item.source || '');
const shortDate = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일`; };
const dotDate = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };

let shared: Promise<NewsArticle[]> | null = null; // 띠와 읽을거리가 한 번만 불러오게 같은 요청을 나눠 쓴다
function loadPosts() {
  if (!shared) {
    shared = api.get<{ items?: NewsArticle[] }>('/news', { params: { page: 0, kind: 'tech' }, timeout: 15000 })
      .then(({ data }) => (data?.items || []).filter(isDevPost))
      .catch((): NewsArticle[] => []);
  }
  return shared;
}

function usePosts() {
  const [posts, setPosts] = useState<NewsArticle[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadPosts().then(list => { if (alive) setPosts(list); });
    return () => { alive = false; };
  }, []);
  return posts;
}

// 이번 주 추천. 3개보다 적거나 못 불러오면 null(최신 글로 대신한다). 불러오는 중에는 undefined
// 서버처럼 한국 시간 월요일로 주를 나눠, 주가 바뀌면 화면을 새로고침하지 않아도 새 추천을 다시 받는다
const weekKey = () => {
  const kst = new Date(Date.now() + 9 * 3600_000);
  kst.setUTCDate(kst.getUTCDate() - ((kst.getUTCDay() + 6) % 7));
  return kst.toISOString().slice(0, 10);
};
let sharedPicks: Promise<NewsArticle[] | null> | null = null;
let sharedWeek = '';
function usePicks() {
  const [picks, setPicks] = useState<NewsArticle[] | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const week = weekKey();
    if (!sharedPicks || sharedWeek !== week) {
      sharedWeek = week;
      sharedPicks = api.get<{ items?: NewsArticle[] }>('/news/picks', { timeout: 15000 })
        .then(({ data }) => { const items = (data?.items || []).filter(isDevPost); return items.length >= 3 ? items : null; })
        .catch((): null => null);
    }
    sharedPicks.then(list => { if (alive) setPicks(list); });
    return () => { alive = false; };
  }, []);
  return picks;
}

// 띠의 한 칸. 사이트 안 소식은 to, 바깥 글은 href와 post가 있다
interface TickerEntry { key: string; label: string; text: string; to?: string; href?: string; post?: NewsArticle }

/** 히어로 아래 흐르는 소식 띠: 새 기술블로그 글과 최근 패치노트. 마우스를 올리면 멈춘다 */
export function HomeTicker() {
  const posts = usePosts();
  if (!posts) return <div className="rd-ticker rd-ticker--empty" aria-hidden="true" />;
  const latest = CHANGELOG[0];
  const entries: TickerEntry[] = [
    ...(latest ? [{ key: 'patch', label: '소식', text: `${latest.version} ${latest.title}`, to: '/changelog' }] : []),
    ...posts.slice(0, 7).map(p => ({ key: p.url, label: dotDate(p.publishedAt), text: `${p.company}, ${p.title}`, href: p.url, post: p })),
  ];
  if (entries.length < 2) return null;
  const row = (copy: string) => entries.map(e => e.to
    ? <Link key={`${copy}${e.key}`} to={e.to} className="rd-tick" tabIndex={copy ? -1 : undefined}><em>{e.label}</em>{e.text}</Link>
    : <a key={`${copy}${e.key}`} href={e.href} target="_blank" rel="noopener noreferrer" className="rd-tick" tabIndex={copy ? -1 : undefined} onClick={() => addToShelf('read', e.post)}><em>{e.label}</em>{e.text}</a>);
  return <div className="rd-ticker" role="region" aria-label="새 소식">
    <div className="rd-track">{row('')}<span className="rd-copy" aria-hidden="true">{row('c')}</span></div>
  </div>;
}

// 회사 이름과 색으로 만든 타일을 먼저 깔고, 대표 이미지가 다 불러와지면 그 위에 서서히 띄운다.
// 이미지 서버가 응답하지 않거나 늦어도 빈 회색 칸 대신 타일이 보인다. 불러오기에 실패하면 이미지를 뺀다
function Thumb({ post, big }: { post: NewsArticle; big?: boolean }) {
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

// 이번 주 읽을거리에 보이는 글 수(크게 하나와 목록 넷)
const READS = 5;
// 추천 뒤에 아직 없는 최신 글을 붙여 READS개를 채운다
const fillReads = (picks: NewsArticle[], posts: NewsArticle[] | null) => {
  const seen = new Set(picks.map(p => p.url));
  return [...picks, ...(posts || []).filter(p => !seen.has(p.url))].slice(0, READS);
};

/** "이번 주 읽을거리": 가장 새 글 하나를 크게, 다음 네 글은 목록으로 */
export default function HomeReads() {
  const posts = usePosts();
  const picks = usePicks();
  const [saved, setSaved] = useState(() => new Set(loadShelf('saved').map(a => a.url)));
  if (picks === undefined) return null; // 추천을 불러오는 동안은 그리지 않아 최신 글이 잠깐 보였다 바뀌지 않게 한다
  // 추천은 주마다 3~5개라, 모자라면 최신 글로 오른쪽 목록 네 칸을 채운다. 최신 글이 오기 전에는 그리지 않아 목록이 늘어나며 밀리지 않게 한다
  if (picks && picks.length < READS && posts === null) return null;
  const list = picks ? fillReads(picks, posts) : posts;
  if (!list || list.length < 3) return null;
  const [first, ...rest] = list.slice(0, READS);
  const toggle = (post: NewsArticle) => setSaved(new Set(toggleShelf('saved', post).map(a => a.url)));
  const open = (post: NewsArticle) => addToShelf('read', post);

  return <section className="mn-section rd" aria-labelledby="rd-title">
    <div className="mn-section-head">
      <h2 id="rd-title">이번 주 읽을거리</h2>
      <span className="mn-note">{picks ? '읽어 볼 만한 기술블로그 글을 골랐어요' : '기업 기술블로그 새 글'}</span>
      <Link to="/tech-blogs" className="mn-section-more">전체 보기 <LineIcon name="chevron" size={14} /></Link>
    </div>
    <div className="rd-grid">
      <a className="rd-feature" href={first.url} target="_blank" rel="noopener noreferrer" onClick={() => open(first)}>
        <Thumb post={first} big />
        <span className="rd-meta">{first.source}<i />{shortDate(first.publishedAt)}</span>
        <b className="rd-title">{first.title}</b>
        {first.reason && <span className="rd-why">{first.reason}</span>}
        {first.topics?.length > 0 && <span className="rd-topics">{first.topics.map(t => <i key={t}>{t}</i>)}</span>}
        {!first.reason && first.summary && <small className="rd-summary">{first.summary}</small>}
      </a>
      <ul className="rd-list">
        {rest.map(post => <li key={post.url} className="rd-row">
          <a href={post.url} target="_blank" rel="noopener noreferrer" onClick={() => open(post)}>
            <Thumb post={post} />
            <span className="rd-row-text">
              <span className="rd-meta">{post.company}<i />{shortDate(post.publishedAt)}</span>
              <b className="rd-title">{post.title}</b>
              {post.reason && <span className="rd-why">{post.reason}</span>}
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
