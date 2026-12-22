import { createContext, useContext, useId, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import type { ChatTurn, CookieSource } from '../types/chat';

// 마크다운을 바꾼 HTML 나무의 마디. 여기서 읽고 만드는 칸만 적는다
interface MarkupNode { type: string; tagName?: string; value?: string; properties?: Record<string, string>; children?: MarkupNode[] }

// Only a verified, line-final citation is presentation markup. Code and links are literal.
function citationMarkers(sources: CookieSource[]) {
  const numbers = new Set(sources.map(source => source.n));
  function visit(parent: MarkupNode) {
    if (!parent.children || ['pre', 'code', 'a'].includes(parent.tagName)) return;
    parent.children = parent.children.flatMap((child, index, siblings) => {
      if (child.type !== 'text') {
        visit(child);
        return [child];
      }
      const parts: MarkupNode[] = [];
      let start = 0;
      for (const match of child.value.matchAll(/[ \t]+\[([1-9]\d?)\](\.?)(?=\n|$)/g)) {
        const end = match.index + match[0].length;
        if (!numbers.has(Number(match[1]))) continue;
        if (end === child.value.length && siblings[index+1] && siblings[index+1].tagName !== 'br') continue;
        parts.push({type:'text', value:child.value.slice(start,match.index) + match[2]});
        if (sources.length > 1) {
          parts.push({type:'element', tagName:'cookie-citation', properties:{number:match[1]}, children:[]});
        }
        start = end;
      }
      parts.push({type:'text', value:child.value.slice(start)});
      return parts;
    });
  }
  return visit;
}

const Citations = createContext<{ sources: CookieSource[]; expanded: number | null; setExpanded: (n: number | null) => void; id: string } | null>(null);
const markdownComponents = {
  a: ({children}) => <span>{children}</span>,
  img: () => null,
  'cookie-citation': function Citation({number}: { number: string }) {
    const { sources, expanded, setExpanded, id } = useContext(Citations);
    const source = sources.find(item => item.n === Number(number));
    const label = sources.indexOf(source)+1;
    return <button type="button" className="cookie-citation" aria-label={`출처 ${label}, ${source.title} 인용문`}
      aria-expanded={expanded === source.n} aria-controls={id}
      onClick={() => setExpanded(expanded === source.n ? null : source.n)}>{label}</button>;
  },
} as Components;

export default function CookieAnswer({ turn }: { turn: ChatTurn }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const id = useId();
  const sources = turn.grounded ? turn.sources ?? [] : [];
  const selected = sources.find(source => source.n === expanded);
  return <div className="cookie-answer">
    <Citations.Provider value={{sources,expanded,setExpanded,id}}>
      <ReactMarkdown skipHtml rehypePlugins={sources.length ? [[citationMarkers,sources]] : []} components={markdownComponents}>{turn.answer}</ReactMarkdown>
    </Citations.Provider>
    {/* 사이트 자료로 확인하지 못한 개념 설명은 그렇다고 알린다 */}
    {turn.status === 'ANSWERED' && !turn.grounded && <small>사이트 자료에서 출처를 찾지 못한 일반 설명이에요.</small>}
    {sources.length > 0 && <div className="cookie-sources">
      <small>출처</small>
      <ul>{sources.map((source,index) => <li key={source.n}>
        <a href={source.url}>{sources.length > 1 && `${index+1}. `}{source.title}</a>
      </li>)}</ul>
      {sources.length > 1 && <div id={id} hidden={!selected}>
        {selected && <blockquote>{selected.excerpt}</blockquote>}
      </div>}
    </div>}
  </div>;
}
