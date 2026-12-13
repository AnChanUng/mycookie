// 기술 블로그(/tech-blogs)의 "나중에 읽기"와 "읽은 글"을 이 기기(localStorage)에 기억한다.
// 학습 기록이 아니라 읽을거리 표시라서 계정과 묶지 않는다. 같은 글은 원문 주소(url)로 구분한다
import type { NewsArticle, ShelfArticle, ShelfKind } from './types/news';

const KEYS: Record<ShelfKind, string> = { saved: 'tech-blog:saved:v1', read: 'tech-blog:read:v1' };
const LIMIT: Record<ShelfKind, number> = { saved: 200, read: 500 };

// 저장할 때 필요한 칸만 남긴다. 원문 주소가 http(s)가 아니면 담지 않는다
const pick = (a: NewsArticle | ShelfArticle): ShelfArticle => ({
  id: a.id, company: String(a.company || ''), source: String(a.source || ''), title: String(a.title || ''),
  url: a.url, summary: a.summary ? String(a.summary) : null, publishedAt: a.publishedAt || null,
});
const valid = (a: unknown): a is ShelfArticle => {
  const item = a as Partial<ShelfArticle> | null;
  return !!item && typeof item.url === 'string' && /^https?:\/\//i.test(item.url) && typeof item.title === 'string' && item.title !== '';
};

export function loadShelf(kind: ShelfKind): ShelfArticle[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEYS[kind]) || '[]');
    return Array.isArray(list) ? list.filter(valid) : [];
  } catch {
    return [];
  }
}

function store(kind: ShelfKind, list: ShelfArticle[]): ShelfArticle[] {
  const kept = list.slice(0, LIMIT[kind]);
  try { localStorage.setItem(KEYS[kind], JSON.stringify(kept)); } catch { /* 저장 공간이 없으면 이번 화면에서만 기억한다 */ }
  return kept;
}

// 맨 앞에 넣는다(이미 있으면 앞으로 옮긴다)
export function addToShelf(kind: ShelfKind, article: NewsArticle | ShelfArticle): ShelfArticle[] {
  if (!valid(article)) return loadShelf(kind);
  return store(kind, [{ ...pick(article), at: Date.now() }, ...loadShelf(kind).filter(a => a.url !== article.url)]);
}

export function removeFromShelf(kind: ShelfKind, url: string): ShelfArticle[] {
  return store(kind, loadShelf(kind).filter(a => a.url !== url));
}

export function toggleShelf(kind: ShelfKind, article: NewsArticle | ShelfArticle): ShelfArticle[] {
  return loadShelf(kind).some(a => a.url === article.url) ? removeFromShelf(kind, article.url) : addToShelf(kind, article);
}

export function clearShelf(kind: ShelfKind): ShelfArticle[] {
  return store(kind, []);
}

export const SHELF_KEYS = KEYS;
