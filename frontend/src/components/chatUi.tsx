import { Link } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { REACTIONS, dayLabel } from './chatFormat';
import type { PublicLook } from '../types/account';
import type { ReactionItem } from '../types/chat';
import '../styles/profile-frames.css';

// 채팅 창 두 곳(전체 채팅 · 1:1 대화)이 함께 쓰는 작은 부품들

const QUICK_EMOJI = ['😀', '😂', '🥹', '😍', '🤔', '😭', '😎', '🙌', '👍', '👏', '🙏', '🔥', '🎉', '💯', '☕', '📚', '💪', '✨', '❤️', '👋'];

// 닉네임마다 늘 같은 색을 준다
function hue(name = '') {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

// look: 프로필 꾸미기에서 고른 { avatar, frame }. 없으면 지금처럼 닉네임 첫 글자
export function Avatar({ name, online, small, look }: { name: string; online?: boolean; small?: boolean; look?: PublicLook | null }) {
  const initial = [...(name || '?').trim()][0] || '?';
  const frame = look?.frame && look.frame !== 'none' ? ` frame-${look.frame}${small ? ' pf-small' : ''}` : '';
  return (
    <span className={`chat-avatar${small ? ' small' : ''}${look?.avatar ? ' emoji' : ''}${frame}`} style={{ '--avatar-hue': hue(name) }} aria-hidden="true">
      {look?.avatar || initial.toUpperCase()}
      {online && <i className="chat-online-dot" />}
    </span>
  );
}

export function DayDivider({ at }: { at: string }) {
  return <div className="chat-day" role="separator"><span>{dayLabel(at)}</span></div>;
}

// 말풍선 아래 반응. 내가 누른 반응은 색으로 표시한다
export function ReactionChips({ items, onToggle }: { items?: ReactionItem[]; onToggle: (emoji: string) => void }) {
  if (!items?.length) return null;
  return (
    <div className="chat-reactions">
      {items.map(r => (
        <button type="button" key={r.emoji} className={`chat-reaction${r.mine ? ' mine' : ''}`}
          aria-pressed={r.mine} aria-label={`${r.emoji} 반응 ${r.count}개`} onClick={() => onToggle(r.emoji)}>
          <span>{r.emoji}</span><b>{r.count}</b>
        </button>
      ))}
    </div>
  );
}

// 말풍선에 마우스를 올리면 뜨는 반응 고르기
export function ReactionPicker({ onPick }: { onPick: (emoji: string) => void }) {
  return (
    <div className="chat-picker" role="toolbar" aria-label="반응 달기">
      {REACTIONS.map(e => <button type="button" key={e} onClick={() => onPick(e)} aria-label={`${e} 반응`}>{e}</button>)}
    </div>
  );
}

// 입력창 옆 이모지 버튼. 고른 이모지를 글에 넣는다
export function EmojiButton({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <span className="chat-emoji" ref={box}>
      <button type="button" className="chat-icon-btn" disabled={disabled} onClick={() => setOpen(o => !o)}
        aria-label="이모지 넣기" aria-expanded={open}>😊</button>
      {open && (
        <div className="chat-emoji-grid" role="dialog" aria-label="이모지">
          {QUICK_EMOJI.map(e => <button type="button" key={e} onClick={() => { onPick(e); setOpen(false); }}>{e}</button>)}
        </div>
      )}
    </span>
  );
}

// 관리 권한 계정에만 보이는 글 삭제 단추. 늘 그려 두어 키보드와 터치로도 닿는다
export function DeleteMessageButton({ nickname, busy, onDelete }: { nickname: string; busy?: boolean; onDelete: () => void }) {
  return (
    <button type="button" className="chat-delete" disabled={busy} onClick={onDelete}
      aria-label={`${nickname}님의 메시지 삭제`} title="메시지 삭제">
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// 대결 초대 글에 든 /duel/방번호 는 누르면 바로 들어가는 참가 버튼으로 보여 준다
export function ChatText({ text }: { text: string }) {
  const m = text.match(/^(.*?)\s*\/duel\/([A-Za-z0-9]{6})\b(.*)$/s);
  if (!m) return text;
  return <>{m[1]} <Link to={`/duel/${m[2].toUpperCase()}`} className="lounge-join">참가하기 →</Link>{m[3]}</>;
}
