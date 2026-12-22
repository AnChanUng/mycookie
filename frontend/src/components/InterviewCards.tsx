import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode, SyntheticEvent } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import { GlossaryCapture } from './StudyGlossary';
import { AnswerCores, coreMarkdown, coreParts } from '../answerCore';
import { DEPTHS, answerTemplateText, categoryName, depthName, templateToText, textToTemplate } from '../data/interviewHub';
import useAnswerTemplates from '../hooks/useAnswerTemplates';
import type { FocusItem, InterviewCard, InterviewQuestion, QuestionDraft, QuestionEdit, QuestionEdits } from '../types/interview';
import '../pages/InterviewHub.css';

// 소유자 전용 면접 화면(면접 준비, 우리FIS 면접, 기업별 면접)이 같이 쓰는 부품. 양식을 고칠 때는 여기만 고친다
// 카드 모양은 data/interviewHub.js의 설명을 따른다. 더할 수 있는 값: cores(핵심어), did(질문 아래에 늘 보이는 실제로 한 일), answerLabel(답변 단추 이름)

/** 왼쪽 메뉴. groups: [{ label, items: [{ id, name, count }], current, choose, sub(위에 줄), soft(옅은 선택) }] */
interface TabGroup {
  label: string;
  items: { id: string; name: string; count?: number }[];
  current: string;
  choose: (id: string) => void;
  sub?: boolean;
  soft?: boolean;
}
export function SideTabs({ label, groups }: { label: string; groups: TabGroup[] }) {
  return <nav className="ih-tabs" aria-label={label}>
    {groups.filter(g => g.items.length).map(g => <div className="ih-tab-group" key={g.label}>
      <span className="ih-side-label">{g.label}</span>
      <div className={`ih-tab-row${g.sub ? ' ih-tab-row--sub' : ''}${g.soft ? ' ih-tab-row--soft' : ''}`}>
        {g.items.map(t => <button key={t.id} type="button" className="ih-tab" aria-pressed={g.current === t.id} onClick={() => g.choose(t.id)}>
          {t.name}<small>{t.count}</small>
        </button>)}
      </div>
    </div>)}
  </nav>;
}

/**
 * 볼 단계 고르기: 전체, 또는 Depth 1·2·3 중 여러 개(예: 1만, 2만, 1과 2). depths는 고른 단계 목록이고 빈 목록이 전체다.
 * 단계 칸은 체크 상자라 Tab으로 옮겨 Space로 켜고 끈다. 모두 고르거나 모두 끄면 전체로 돌아간다
 */
type DepthProps = { depths: number[]; setDepths: (depths: number[]) => void };
export function DepthFilter({ depths, setDepths }: DepthProps) {
  const all = Object.keys(DEPTHS).map(Number);
  const toggle = (d: number) => {
    const next = depths.includes(d) ? depths.filter(v => v !== d) : [...depths, d].sort((a, b) => a - b);
    setDepths(next.length === all.length ? [] : next);
  };
  return <fieldset className="ih-seg">
    <legend className="sr-only">볼 단계(여러 개 고를 수 있음)</legend>
    <label title="모든 단계">
      <input type="checkbox" checked={!depths.length} onChange={() => setDepths([])} />
      <span>전체</span>
    </label>
    {all.map(d => <label key={d} title={DEPTHS[d as keyof typeof DEPTHS]}>
      <input type="checkbox" checked={depths.includes(d)} onChange={() => toggle(d)} />
      <span>Depth {d}</span>
    </label>)}
  </fieldset>;
}

/** 검색, 하나씩 보기, 볼 단계, 완료 숨기기, 완료 수. children은 완료 숨기기 뒤에 둔다 */
type ToolbarProps = DepthProps & {
  query: string;
  setQuery: (query: string) => void;
  hideDone: boolean;
  setHideDone: (hide: boolean) => void;
  done: number;
  total: number;
  canFocus: boolean;
  openFocus: () => void;
  children?: ReactNode;
};
export function Toolbar({ query, setQuery, depths, setDepths, hideDone, setHideDone, done, total, canFocus, openFocus, children }: ToolbarProps) {
  return <div className="ih-toolbar">
    <div className="ih-toolbar-row">
      <input type="search" aria-label="질문 검색" placeholder="질문, 주제 검색" value={query} onChange={e => setQuery(e.target.value)} />
      <button type="button" className="ih-focus-btn" disabled={!canFocus} onClick={openFocus}>하나씩 보기</button>
    </div>
    <div className="ih-toolbar-row">
      <DepthFilter depths={depths} setDepths={setDepths} />
      <label className="ih-check"><input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} /> 완료 숨기기</label>
      {children}
      <span className="ih-progress">완료 {done}/{total}</span>
    </div>
  </div>;
}

const emphasized = (line: string) => line.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

/**
 * 답변 템플릿 안내. 상자 하나 안에 두괄식, 두 가지, 두괄식 세 방식(일반형, 재정의, 구체화)을 나란히 둔다.
 * 접었다 펼 수 있고, 글을 복사할 수 있다. token을 주면 소유자는 템플릿 글을 고쳐 서버에 저장하고 기본값으로 되돌릴 수 있다
 */
export function AnswerTemplate({ open = false, token = '' }: { open?: boolean; token?: string }) {
  const { templates, owner, save, reset } = useAnswerTemplates(token);
  const [copied, setCopied] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [message, setMessage] = useState({ id: '', text: '' });
  const [busy, setBusy] = useState(false);
  const copy = async (id: string) => {
    try { await navigator.clipboard.writeText(answerTemplateText(id, templates)); setCopied(id); } catch { setCopied(''); }
  };
  const run = async (id: string, job: () => Promise<void>, done: string) => {
    setBusy(true);
    try { await job(); setEditing(null); setMessage({ id, text: done }); } catch { setMessage({ id, text: '저장하지 못했어요. 다시 시도해 주세요.' }); } finally { setBusy(false); }
  };
  const submit = (e: SyntheticEvent, id: string) => {
    e.preventDefault();
    const lines = textToTemplate(editing.text);
    if (!lines.length) { setMessage({ id, text: '한 줄 이상 적어 주세요.' }); return; }
    run(id, () => save(id, lines), '저장했어요.');
  };
  return <details className="ih-template" open={open}>
    <summary>답변 템플릿</summary>
    <div className="ih-template-grid">
      {templates.map(({ id, name, lines, edited }) => <section key={id} aria-label={`${name} 템플릿`}>
        <h3>{name}{edited && <small className="ih-template-edited">고침</small>}</h3>
        {editing?.id === id
          ? <form className="ih-template-edit" onSubmit={e => submit(e, id)}>
            <label>
              <span className="ih-template-hint">한 줄에 "라벨: 문장"으로 적어요. **굵게**도 쓸 수 있어요.</span>
              <textarea rows={Math.max(4, lines.length + 2)} value={editing.text} onChange={e => setEditing({ id, text: e.target.value })} autoFocus />
            </label>
            <p className="ih-template-foot">
              <button type="submit" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
              <button type="button" className="ih-ghost" disabled={busy} onClick={() => setEditing(null)}>취소</button>
            </p>
          </form>
          : <ol>{lines.map(([label, line], i) => <li key={i}><span className="ih-template-label">{label}</span><p>{emphasized(line)}</p></li>)}</ol>}
        {editing?.id !== id && <p className="ih-template-foot">
          <button type="button" className="ih-ghost" onClick={() => copy(id)}>{name} 복사</button>
          {owner && <button type="button" className="ih-ghost" disabled={busy} onClick={() => { setMessage({ id: '', text: '' }); setEditing({ id, text: templateToText(lines) }); }}>고치기</button>}
          {owner && edited && <button type="button" className="ih-ghost" disabled={busy} onClick={() => run(id, () => reset(id), '기본값으로 되돌렸어요.')}>기본값으로</button>}
          <span role="status">{copied === id ? '복사했어요.' : message.id === id ? message.text : ''}</span>
        </p>}
      </section>)}
    </div>
  </details>;
}

/** 학습 완료 기록이 어디에 저장되는지 알리는 한 줄 */
export function CompletionStatus({ status, retry }: { status: string; retry: () => void }) {
  if (status === 'saved') return null;
  return <p className="ih-status" role="status">{(({
    guest: '학습 완료는 이 브라우저에만 남아요.', loading: '학습 완료 기록을 불러오는 중…', saving: '학습 완료 기록을 저장하는 중…',
    error: '계정 저장에 실패했어요. 이 기기에 보관하고 다시 시도해요.',
    expired: '로그인이 만료됐어요. 다시 로그인하면 기록을 불러와요.',
  }) as Record<string, string>)[status]} {status === 'error' && <button type="button" className="ih-link-btn" onClick={retry}>다시 저장</button>}</p>;
}

type QuestionFormProps = {
  title: string;
  form: QuestionDraft;
  setForm: (form: QuestionDraft) => void;
  onSubmit: (e: SyntheticEvent) => void;
  onCancel: () => void;
  saving?: boolean;
};
export function QuestionForm({ title, form, setForm, onSubmit, onCancel, saving }: QuestionFormProps) {
  // 템플릿 안내 상자에서 고친 글을 그대로 넣는다
  const { templates } = useAnswerTemplates();
  return <form className="ih-edit-form" onSubmit={onSubmit} aria-label={title}>
    <label>질문<input value={form.question} onChange={e => setForm({ ...form, question: e.target.value })} autoFocus required /></label>
    <label>답변<textarea rows={6} value={form.answer} onChange={e => setForm({ ...form, answer: e.target.value })} /></label>
    <div className="ih-edit-actions">
      <button type="submit" disabled={saving || !form.question.trim()}>{saving ? '저장 중…' : '저장'}</button>
      {/* 쓰던 답이 있으면 지우지 않고 아래에 붙인다 */}
      {templates.map(({ id, name }) => <button key={id} type="button" className="ih-ghost"
        onClick={() => setForm({ ...form, answer: [form.answer.trimEnd(), answerTemplateText(id, templates)].filter(Boolean).join('\n\n') })}>{name} 템플릿 넣기</button>)}
      {/* 저장 중에 닫고 다시 열면 앞선 저장이 끝날 때 새로 적던 글까지 닫힌다 */}
      <button type="button" className="ih-ghost" disabled={saving} onClick={onCancel}>취소</button>
    </div>
  </form>;
}

/**
 * 질문 카드 한 장. edits를 주면 수정, 삭제 단추가 나온다. hideCores는 핵심어를 가린다(가리고 복습).
 * follow({ completed, toggle, hideDone })를 주면 꼬리질문마다 학습 완료를 표시하고, hideDone이면 완료한 꼬리질문을 숨긴다
 */
type CardProps = {
  card: InterviewCard;
  done?: boolean;
  toggleDone?: () => void;
  startFocus?: () => void;
  edits?: QuestionEdits | null;
  hideCores?: boolean;
  follow?: { completed: string[]; toggle: (id: string) => void; hideDone?: boolean } | null;
  defaultFollowOpen?: boolean;
};
export function Card({ card, done, toggleDone, startFocus, edits = null, hideCores = false, follow = null, defaultFollowOpen = false }: CardProps) {
  const [answerOpen, setAnswerOpen] = useState(false);
  const [followOpen, setFollowOpen] = useState(defaultFollowOpen);
  const [form, setForm] = useState<QuestionDraft | null>(null);
  // 직접 추가한 질문은 추가할 때의 값(단계, 분류)을 그대로 두고 질문과 답만 바꾼다
  const saved = edits?.rows.find(r => r.id === card.id);
  const submitEdit = async (e: SyntheticEvent) => {
    e.preventDefault();
    const question = form.question.trim();
    if (!question) return;
    const base = card.added ? { added: true, stage: saved?.stage ?? 1, category: saved?.category || '직접 추가', hub: saved?.hub || 'personal' } : {};
    if (await edits.save({ ...base, id: card.answerId ?? card.id, question, answer: form.answer.trim() })) setForm(null);
  };
  // 삭제는 묻지 않고 바로 목록에서 없앤다
  const remove = () => edits.save({ id: card.id, deleted: true });
  if (form) return <article className="ih-card" id={`ih-${card.id}`}>
    <QuestionForm title="질문 수정" form={form} setForm={setForm} onSubmit={submitEdit} onCancel={() => setForm(null)} saving={edits.saving} />
  </article>;
  const n = card.followups.length;
  const followDone = follow ? card.followups.filter(f => follow.completed.includes(f.id)).length : 0;
  const shownFollowups = follow?.hideDone ? card.followups.filter(f => !follow.completed.includes(f.id)) : card.followups;
  const answerLabel = card.answerLabel || '모범답안';
  return <article className={`ih-card${done ? ' is-done' : ''}`} id={`ih-${card.id}`}>
    <div className="ih-card-top">
      <span className="ih-tag">{card.topic}</span>
      {card.depth > 0 && <span className={`ih-depth ih-depth--${card.depth}`}>{depthName(card.depth)}</span>}
      {card.source && <span className="ih-tag ih-tag--soft">{card.source}</span>}
      <label className="ih-done"><input type="checkbox" aria-label={`${card.question} 학습 완료`} checked={done} onChange={toggleDone} /> 학습 완료</label>
    </div>
    {card.parent && <p className="ih-parent">앞 질문: {card.parent}</p>}
    {/* 질문을 누르면 그 질문부터 하나씩 보기로 들어가 바로 답해 볼 수 있다 */}
    <h3 className="ih-question"><button type="button" className="ih-question-btn" title="이 질문부터 하나씩 보기" onClick={startFocus}>{card.sourceLabel && <span className="ih-question-source">[{card.sourceLabel}] </span>}{card.question}</button></h3>
    {card.cores?.length > 0 && !hideCores && <p className="ih-cores">{card.cores.join(' → ')}</p>}
    {card.did && <p className="ih-card-did"><b>실제로 한 일</b>{card.did}</p>}
    <div className="ih-card-actions">
      <button type="button" aria-expanded={answerOpen} onClick={() => setAnswerOpen(v => !v)}>{answerOpen ? `${answerLabel} 접기` : answerLabel}</button>
      {n > 0 && <button type="button" aria-expanded={followOpen} onClick={() => setFollowOpen(v => !v)}>{followOpen ? '꼬리질문 접기' : `꼬리질문 ${n}`}{followDone ? `, 완료 ${followDone}` : ''}</button>}
      {!answerOpen && <GlossaryCapture item={card} />}
      {edits && <span className="ih-edit-btns">
        <button type="button" className="ih-ghost" onClick={() => setForm({ question: card.question, answer: card.answer })}>수정</button>
        {!edits.editOnly && !card.fixed && <button type="button" className="ih-ghost ih-delete" disabled={edits.saving} onClick={remove}>삭제</button>}
      </span>}
    </div>
    {answerOpen && <Answer item={card} />}
    {followOpen && <ol className="ih-followups">{shownFollowups.map(f => <Followup key={f.id} item={f} edits={edits?.followups ? edits : null}
      done={follow ? follow.completed.includes(f.id) : null} toggleDone={() => follow.toggle(f.id)} />)}</ol>}
    {followOpen && shownFollowups.length < n && <p className="ih-hidden-note">완료한 꼬리질문 {n - shownFollowups.length}개를 숨겼어요.</p>}
  </article>;
}

/** 꼬리질문 한 줄. edits를 주면 질문과 답변을 고칠 수 있고, edits.followupDelete가 켜져 있으면 지울 수도 있다. done이 null이 아니면 학습 완료 칸을 둔다 */
type FollowupProps = {
  item: InterviewQuestion;
  edits?: QuestionEdits | null;
  done?: boolean | null;
  toggleDone?: () => void;
  onDelete?: ((id: string) => void) | null;
  deleting?: boolean;
};
function Followup({ item, edits = null, done = null, toggleDone, onDelete = null, deleting = false }: FollowupProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<QuestionDraft | null>(null);
  const submit = async (e: SyntheticEvent) => {
    e.preventDefault();
    const question = form.question.trim();
    if (question && await edits.save({ id: item.id, question, answer: form.answer.trim() })) setForm(null);
  };
  if (form) return <li className="ih-follow">
    <QuestionForm title="꼬리질문 수정" form={form} setForm={setForm} onSubmit={submit} onCancel={() => setForm(null)} saving={edits.saving} />
  </li>;
  return <li className={`ih-follow${item.depth ? ` ih-follow--${item.depth}` : ''}${done ? ' is-done' : ''}`}>
    {item.depth > 0 && <span className={`ih-depth ih-depth--${item.depth}`}>{depthName(item.depth)}</span>}
    {done !== null && <label className="ih-done ih-follow-done"><input type="checkbox" aria-label={`${item.question} 학습 완료`} checked={done} onChange={toggleDone} /> 학습 완료</label>}
    <p className="ih-follow-q">{item.question}</p>
    <button type="button" className="ih-link-btn" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? '답변 접기' : '답변 보기'}</button>
    {edits && <button type="button" className="ih-link-btn" aria-label={`${item.question} 수정`} onClick={() => setForm({ question: item.question, answer: item.answer })}>수정</button>}
    {(edits?.followupDelete || onDelete) && <button type="button" className="ih-link-btn ih-follow-delete" aria-label={`${item.question} 삭제`} disabled={edits?.saving || deleting} onClick={() => onDelete ? onDelete(item.id) : edits.save({ id: item.id, deleted: true })}>삭제</button>}
    {!open && <GlossaryCapture item={item} />}
    <Draft key={item.id} id={item.id} small />
    {open && <Answer item={item} />}
  </li>;
}

function CoreText({ text, id, phrases = [] }: { text: string; id: string; phrases?: string[] }) {
  const cores = useContext(AnswerCores);
  const merged = { [id]: [...(cores?.[id] || []), ...(phrases || [])].filter(phrase => typeof phrase === 'string' && phrase.length > 0) };
  return text.split(/(\*\*[^*]+\*\*)/g).map((segment, i) =>
    segment.startsWith('**') && segment.endsWith('**') && segment.length > 4
      ? <strong className="answer-core" key={i}>{segment.slice(2, -2)}</strong>
      : <span key={i}>{coreParts(segment, id, merged).map((part, j) => part.bold
        ? <strong className="answer-core" key={j}>{part.text}</strong> : part.text)}</span>);
}

const strongAsCore: Components = { strong: ({ children }) => <strong className="answer-core">{children}</strong> };

/** 모범답안과 답변 포인트 */
function Answer({ item, big = false }: { item: InterviewQuestion; big?: boolean }) {
  const cores = useContext(AnswerCores);
  const empty = !item.answer && !item.points?.length && !item.intent;
  // 단계별 보기에서 대표로 올라온 질문은 카드 id가 아니라 원래 질문 id로 핵심어를 찾는다
  const coreId = item.answerId ?? item.id;
  // 지정된 핵심어가 없는 일반 문답은 두괄식 첫 문장만 강조한다. 마크다운의 명시적 강조는 그대로 둔다.
  const marked = [...(cores?.[coreId] || []), ...(item.cores || [])].filter(phrase => typeof phrase === 'string' && phrase && item.answer?.includes(phrase));
  const lead = item.answer?.trim().split(/\n|(?<=[.!?。])\s/)[0] || '';
  const phrases = marked.length || item.answer?.includes('**') || item.format === 'markdown' || lead.length > 100
    ? marked : [...marked, lead].filter(Boolean);
  return <div className={`ih-answer${big ? ' ih-answer--big' : ''}`}>
    {item.intent && <p className="ih-answer-note"><strong>면접관 의도</strong> {item.intent}</p>}
    {item.answer && (item.format === 'markdown'
      ? <div className="ih-answer-body"><ReactMarkdown components={strongAsCore}>{coreMarkdown(item.answer, coreId, { [coreId]: marked })}</ReactMarkdown></div>
      : item.format === 'original'
        ? <div className="ih-answer-body ih-pre"><CoreText text={item.answer} id={coreId} phrases={phrases} /></div>
        : <div className="ih-answer-body">{item.answer.split('\n').filter(l => l.trim()).map((l, i) => <p key={i}><CoreText text={l} id={coreId} phrases={phrases} /></p>)}</div>)}
    {item.points?.length > 0 && <><p className="ih-answer-label">답변 포인트</p><ul>{item.points.map((p, i) => <li key={i}>{p}</li>)}</ul></>}
    {empty && <p className="ih-answer-note">아직 적어 둔 답변이 없어요.</p>}
    <GlossaryCapture item={item} />
  </div>;
}

/** 하나씩 보기: 질문 하나, 답변 하나를 화면 가득 한 장씩. ←, → 로 넘기고 스페이스로 답변을 열고 Esc로 닫는다 */
// loop를 주면 마지막 장 다음에 첫 장으로 돌아가 끝없이 이어진다
/** 하나씩 보기에서 모범답안을 보기 전에 내 답을 직접 써 보는 칸. 쓴 글은 이 브라우저에만 남아 다음에 열어도 이어 쓴다 */
export function Draft({ id, small = false }: { id: string; small?: boolean }) {
  const key = `ih-draft:${id}`;
  const [text, setText] = useState(() => { try { return localStorage.getItem(key) || ''; } catch { return ''; } });
  const [open, setOpen] = useState(() => !!text);
  const write = (value: string) => {
    setText(value);
    try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* 저장 공간이 없으면 화면에서만 쓴다 */ }
  };
  // 꼬리질문은 작게: 처음엔 글자 단추만 두고, 누르면 두 줄 입력 칸을 연다
  if (small) return open
    ? <label className="ih-mini-draft"><span>내 답</span>
      <textarea rows={2} value={text} autoFocus={!text} onChange={e => write(e.target.value)} onBlur={() => { if (!text.trim()) setOpen(false); }} placeholder="한두 문장으로 먼저 답해 보세요. 이 기기에만 저장돼요." />
    </label>
    : <button type="button" className="ih-link-btn ih-mini-open" onClick={() => setOpen(true)}>내 답 쓰기</button>;
  return <label className="ih-focus-draft">내 답 써 보기
    <textarea rows={5} value={text} onChange={e => write(e.target.value)} placeholder="모범답안을 보기 전에 직접 써 보세요. 이 기기에만 저장돼요." />
  </label>;
}

// toggle을 주지 않으면(학습 완료를 기록하지 않는 화면) 학습 완료 칸을 그리지 않는다.
// 대표 질문 장에서는 카드처럼 핵심어, 꼬리질문 목록도 볼 수 있다(hideCores면 핵심어를 가린다)
type FocusModeProps = {
  deck: FocusItem[];
  start: number;
  completed?: string[];
  toggle?: ((id: string) => void) | null;
  onClose: () => void;
  loop?: boolean;
  hideCores?: boolean;
  stepDone?: boolean;
  /** 지운 질문 번호들을 돌려준다(지우지 못했으면 빈 값) */
  onDelete?: ((id: string) => Promise<string[] | null | undefined>) | null;
  deleting?: boolean;
  deleteError?: string;
  edits?: QuestionEdits | null;
};
export function FocusMode({ deck: initialDeck, start, completed = [], toggle = null, onClose, loop = false, hideCores = false, stepDone = false, onDelete = null, deleting = false, deleteError = '', edits = null }: FocusModeProps) {
  const [deck, setDeck] = useState(initialDeck);
  const [index, setIndex] = useState(start);
  const [shown, setShown] = useState(false);
  const [followOpen, setFollowOpen] = useState(false);
  const [form, setForm] = useState<QuestionDraft | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const item = deck[index];
  const busy = deleting || !!edits?.saving;
  const editing = !!form;
  const canEdit = (entry: FocusItem | InterviewQuestion) => !!edits && (!edits.canEdit || edits.canEdit(entry));
  // 서버 저장이 성공한 뒤 목록/현재 장/펼친 꼬리질문을 동일한 실제 문항 ID로 갱신한다.
  const saveEdit = async (row: QuestionEdit) => {
    if (!await edits.save(row)) return false;
    const idOf = (entry: InterviewQuestion) => entry.answerId ?? entry.id;
    const original = deck.find(entry => idOf(entry) === row.id);
    const apply = <T extends InterviewQuestion>(entry: T): T => idOf(entry) === row.id ? { ...entry, question: row.question, answer: row.answer, cores: [] } : entry;
    setDeck(previous => previous.map(entry => ({
      ...apply(entry),
      ...(original && entry.cardId === original.cardId && entry.parent === original.question ? { parent: row.question } : {}),
      ...(entry.followups ? { followups: entry.followups.map(apply) } : {}),
    })));
    return true;
  };
  const submitEdit = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (form.question.trim() && await saveEdit({ id: item.answerId ?? item.id, question: form.question.trim(), answer: form.answer.trim() })) {
      setForm(null);
      setShown(true);
    }
  };
  const go = useCallback((step: number) => {
    if (busy || editing) return;
    setIndex(i => (loop ? (i + step + deck.length) % deck.length : Math.min(deck.length - 1, Math.max(0, i + step))));
    setShown(false);
    setFollowOpen(false);
  }, [deck.length, loop, busy, editing]);
  const shuffle = () => {
    if (busy || editing) return;
    const next = [...deck];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setDeck(next);
    setIndex(0);
    setShown(false);
    setFollowOpen(false);
  };

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => { document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Tab은 이 창 안에서만 돈다(뒤에 가려진 화면의 단추로 초점이 빠지지 않게)
      if (e.key === 'Tab') {
        const stops = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea, a[href]') || [])];
        if (!stops.length) return;
        const at = stops.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at === stops.length - 1 ? 0 : at + 1);
        e.preventDefault();
        stops[next].focus();
        return;
      }
      // 내 답을 쓰는 동안에는 화살표와 스페이스가 글자 입력으로 쓰이게 둔다(Esc는 닫는다)
      if ((e.target as HTMLElement | null)?.tagName === 'TEXTAREA' && e.key !== 'Escape') return;
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') { if (editing && !busy) setForm(null); else if (!busy) onClose(); }
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if ((e.key === ' ' || e.key === 'Enter') && e.target === dialog.current) { e.preventDefault(); setShown(v => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose, editing, busy]);

  const removeItem = async (id: string) => {
    if (!onDelete || deleting) return;
    const removed = await onDelete(id);
    if (!removed?.length) return;
    const gone = new Set(removed);
    const next = deck.filter(entry => !gone.has(entry.id)).map(entry => entry.followups
      ? { ...entry, followups: entry.followups.filter(f => !gone.has(f.id)) } : entry);
    if (!next.length) { onClose(); return; }
    const same = next.findIndex(entry => entry.id === item.id);
    setDeck(next);
    setIndex(same >= 0 ? same : Math.min(index, next.length - 1));
    if (same < 0) { setShown(false); setFollowOpen(false); }
  };

  if (!item) return null;
  // 꼬리질문 장에는 followups가 없다(대표 질문 장에서만 목록을 편다)
  const follows = item.followups || [];
  // stepDone이면 꼬리질문은 카드가 아니라 그 꼬리질문에 학습 완료를 표시한다
  const doneId = stepDone && item.followupIndex > 0 ? item.id : item.cardId;
  return <div className="ih-focus" role="dialog" aria-modal="true" aria-label="하나씩 보기" tabIndex={-1} ref={dialog}>
    <div className="ih-focus-bar">
      <span className="ih-focus-count">{index + 1} / {deck.length}</span>
      {item.category && <span className="ih-tag">{categoryName(item.category)}</span>}
      <span className="ih-tag ih-tag--soft">{item.topic}</span>
      {item.depth > 0 && <span className={`ih-depth ih-depth--${item.depth}`}>{depthName(item.depth)}</span>}
      <span className="ih-focus-spacer" />
      {toggle && <label className="ih-done"><input type="checkbox" aria-label={`${item.question} 학습 완료`} checked={completed.includes(doneId)} onChange={() => toggle(doneId)} /> 학습 완료</label>}
      {canEdit(item) && !editing && <button type="button" className="ih-ghost" disabled={busy} onClick={() => setForm({ question: item.question, answer: item.answer })} aria-label={item.question + ' 수정'}>수정</button>}
      {onDelete && !item.fixed && <button type="button" className="ih-ghost ih-delete" disabled={busy || editing} onClick={() => removeItem(item.id)} aria-label={`${item.question} 삭제`}>삭제</button>}
      <button type="button" className="ih-ghost" disabled={busy || editing} onClick={shuffle}>섞기</button>
      <button type="button" className="ih-ghost" disabled={busy} onClick={onClose} aria-label="하나씩 보기 닫기">닫기</button>
    </div>
    <div className="ih-focus-stage">
      {(deleteError || edits?.error) && <p role="alert" className="ih-edit-error">{deleteError || edits?.error}</p>}
      {editing ? <QuestionForm title="질문 수정" form={form} setForm={setForm} onSubmit={submitEdit} onCancel={() => setForm(null)} saving={busy} /> : <>
      {item.parent && <p className="ih-focus-parent">앞 질문: {item.parent}</p>}
      <h2 className="ih-focus-q">{item.sourceLabel && <span className="ih-question-source">[{item.sourceLabel}] </span>}{item.question}</h2>
      {!shown && <GlossaryCapture item={item} />}
      {item.cores?.length > 0 && !hideCores && <p className="ih-cores ih-focus-cores">{item.cores.join(' → ')}</p>}
      <Draft key={item.id} id={item.id} />
      {shown
        ? <Answer item={item} big />
        : <button type="button" className="ih-focus-reveal" onClick={() => setShown(true)}>답변 보기</button>}
      {follows.length > 0 && <div className="ih-focus-follow">
        <button type="button" className="ih-focus-more" aria-expanded={followOpen} onClick={() => setFollowOpen(v => !v)}>{followOpen ? '꼬리질문 접기' : `꼬리질문 ${follows.length}`}</button>
        {followOpen && <ol className="ih-followups">{follows.map(f => <Followup key={f.id} item={f} done={stepDone && toggle ? completed.includes(f.id) : null} toggleDone={() => toggle?.(f.id)} edits={canEdit(f) ? { ...edits, followupDelete: false, save: saveEdit } : null} onDelete={onDelete ? removeItem : null} deleting={busy} />)}</ol>}
      </div>}
      </>}
    </div>
    <div className="ih-focus-nav">
      <button type="button" disabled={busy || editing || (!loop && index === 0)} onClick={() => go(-1)}>← 이전</button>
      <span className="ih-focus-hint">← → 넘기기, 스페이스 답변, Esc 닫기</span>
      <button type="button" disabled={busy || editing || (!loop && index === deck.length - 1)} onClick={() => go(1)}>다음 →</button>
    </div>
  </div>;
}
