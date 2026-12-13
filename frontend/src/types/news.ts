// 기술블로그와 뉴스룸 글 하나(GET /news 의 items). 추천 글(GET /news/picks)에는 고른 이유와 주제가 더 붙는다
export interface NewsArticle {
  id: number | string;
  company: string;
  source: string;
  title: string;
  url: string;
  summary?: string | null;
  publishedAt?: string | null;
  imageUrl?: string | null;
  reason?: string;
  topics?: string[];
}

// 이 기기에 담아 둔 글. 담은 시각(at)이 붙는다
export interface ShelfArticle {
  id: number | string;
  company: string;
  source: string;
  title: string;
  url: string;
  summary: string | null;
  publishedAt: string | null;
  at?: number;
}

export type ShelfKind = 'saved' | 'read';
