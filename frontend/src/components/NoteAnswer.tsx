import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';

// 전공노트와 웹노트의 문답 하나에서 답변에 쓰는 칸
interface NoteEntry {
  answer?: string;
  answerMarkdown?: string;
  answerLabel?: string;
  revised?: boolean;
  sourceUrl?: string;
  references?: { title: string; url: string }[];
}

export default function NoteAnswer({ entry }: { entry: NoteEntry }) {
  return <div className="notes-answer">
    <h4>{entry.answerLabel || <>{entry.revised && '보완 답변'}{entry.revised && entry.sourceUrl && ', '}{entry.sourceUrl ? <a className="notes-original" href={entry.sourceUrl} target="_blank" rel="noreferrer" title="원문으로 이동 (새 탭)">{entry.revised ? '원문' : '원문 답변'}</a> : !entry.revised && '핵심 답변'}</>}</h4>
    {entry.answerMarkdown
      ? <div className="notes-markdown"><Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, rehypeSanitize]}>{entry.answerMarkdown.replace(/<\/br\s*>/gi, '<br>')}</Markdown></div>
      : <p>{entry.answer}</p>}
    {!!entry.references?.length && <div className="notes-answer-references">
      <strong>참고 자료</strong>
      <ul>{entry.references.map(ref => <li key={ref.url}><a href={ref.url} target="_blank" rel="noreferrer">{ref.title} ↗</a></li>)}</ul>
    </div>}
  </div>;
}
