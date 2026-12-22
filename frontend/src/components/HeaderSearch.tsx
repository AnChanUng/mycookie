import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import './HeaderSearch.css';

// 머리말 오른쪽 돋보기. 누르거나 '/', Ctrl+K(맥은 Cmd+K)를 누르면 화면 위에 검색창이 뜨고,
// 입력하면 서버 검색(GET /api/v1/search)으로 종류마다 앞의 몇 건을 바로 보여 준다. 전체는 검색 화면(/search)에서 본다.
// 서버를 쓸 수 없으면 검색 화면으로 보낸다(그 화면은 브라우저 검색으로 대신한다)
const DEBOUNCE_MS = 200;
const PER_KIND = 3;
const GROUPS = [
  { kind: 'question', label: '문제' },
  { kind: 'note', label: '전공노트' },
  { kind: 'web', label: '웹노트' },
];
// 기업 기술블로그 글은 검색에 넣지 않는다(기술블로그 화면에서만 원문 링크로 소개한다)

// 검색 결과 하나와 종류별 개수(GET /search)
interface SearchHit { kind?: string; bank?: string; id: string; title: string; snippet?: string; match?: string; url?: string }
interface SearchState { query: string; items: SearchHit[] | null; counts: Record<string, number> | null; failed: boolean }

const isTyping = (el: HTMLElement | null) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
const inBody = (node: ReactNode) => (typeof document !== 'undefined' && document.body ? createPortal(node, document.body) : node);

function SearchIcon({ size = 18 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" />
  </svg>;
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState('');
  const [state, setState] = useState<SearchState>({ query: '', items: null, counts: null, failed: false });
  const [active, setActive] = useState(0);
  const query = input.trim().replace(/\s+/g, ' ');

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (!query || query.length > 100) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.get('/search', { params: { q: query, kind: 'all' }, signal: controller.signal, timeout: 3000 })
        .then(({ data }) => setState({ query, items: data.items || [], counts: data.counts || null, failed: false }))
        .catch(() => { if (!controller.signal.aborted) setState({ query, items: null, counts: null, failed: true }); });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const fresh = state.query === query;
  // 종류마다 앞의 몇 건만. 문제는 해설까지 보려면 검색 화면으로 간다
  const groups = useMemo(() => {
    if (!fresh || !state.items) return [];
    let start = 0;
    return GROUPS.map(g => ({ ...g, items: state.items.filter(i => (i.kind || 'question') === g.kind).slice(0, PER_KIND), count: state.counts?.[g.kind] ?? 0 }))
      .filter(g => g.items.length)
      // 키보드로 오르내릴 때 쓰는 전체 순번의 시작 자리
      .map(g => { const out = { ...g, start }; start += g.items.length; return out; });
  }, [fresh, state]);
  const flat = useMemo(() => groups.flatMap(g => g.items), [groups]);
  const fullPath = `/search?q=${encodeURIComponent(query)}`;

  const open = useCallback((item: SearchHit | null) => {
    onClose();
    if (!item) { navigate(fullPath); return; }
    navigate(item.kind && item.kind !== 'question' && item.url ? item.url : fullPath);
  }, [navigate, fullPath, onClose]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, flat.length)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && query) { e.preventDefault(); open(active < flat.length ? flat[active] : null); }
  };

  return inBody(
    <div className="hsr-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="hsr-panel" role="dialog" aria-modal="true" aria-label="검색">
        <div className="hsr-field">
          <SearchIcon size={20} />
          <input ref={inputRef} type="search" value={input} maxLength={100} placeholder="문제, 노트 검색"
            aria-label="검색어" aria-controls="hsr-results" aria-activedescendant={query && flat.length ? `hsr-item-${active}` : undefined}
            onChange={e => { setInput(e.target.value); setActive(0); }} onKeyDown={onKeyDown} />
          <kbd className="hsr-esc" onClick={onClose}>Esc</kbd>
        </div>

        <div id="hsr-results" className="hsr-results" role="listbox" aria-label="검색 결과">
          {!query && <p className="hsr-hint">찾고 싶은 개념을 입력해 보세요. 예: 교착상태, 정규화, 멱등성</p>}
          {query && fresh && state.failed && (
            <p className="hsr-hint">지금은 빠른 검색을 쓸 수 없어요. <Link to={fullPath} onClick={onClose}>검색 화면에서 찾기 →</Link></p>
          )}
          {query && fresh && state.items && !groups.length && <p className="hsr-hint">"{query}"에 맞는 결과가 없어요.</p>}
          {query && !fresh && <p className="hsr-hint">찾는 중…</p>}
          {groups.map(g => (
            <section key={g.kind} className="hsr-group">
              <h3>{g.label}<small>{g.count}</small></h3>
              {g.items.map((item, n) => {
                const i = g.start + n;
                return (
                  <button key={`${item.kind}:${item.bank}:${item.id}`} id={`hsr-item-${i}`} type="button" role="option" aria-selected={active === i}
                    className={`hsr-item${active === i ? ' on' : ''}`} data-kind={item.kind || 'question'}
                    onMouseEnter={() => setActive(i)} onClick={() => open(item)}>
                    <b>{item.title}</b>
                    {item.snippet && <span>{item.snippet}</span>}
                    {item.match === 'meaning' && <i className="hsr-meaning">뜻이 비슷함</i>}
                  </button>
                );
              })}
            </section>
          ))}
        </div>

        {query && (
          <button type="button" id={`hsr-item-${flat.length}`} className={`hsr-all${active === flat.length ? ' on' : ''}`}
            onMouseEnter={() => setActive(flat.length)} onClick={() => open(null)}>
            "{query}" 전체 결과 보기 →
          </button>
        )}
      </div>
    </div>,
  );
}

export default function HeaderSearch() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const combo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
      if (combo || (e.key === '/' && !isTyping(e.target as HTMLElement | null))) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button ref={buttonRef} type="button" className={`hsearch-btn${open ? ' on' : ''}`} aria-label="검색 (단축키 /)" title="검색 (/ 또는 Ctrl+K)"
        aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <SearchIcon />
      </button>
      {open && <SearchPanel onClose={close} />}
    </>
  );
}
