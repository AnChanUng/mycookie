import { useEffect, useRef, useState } from 'react';
import api from '../api';
import LineIcon from '../components/LineIcon';

const fortunes = [
  ['뜻밖의 연락', '한동안 뜸했던 친구가 반가운 소식을 들고 와요. 먼저 안부를 물어도 좋아요.'],
  ['한 번 더 해 볼 운', '아깝게 놓친 기회가 다시 찾아와요. 이번엔 망설이지 말고 손을 들어 보세요.'],
  ['산책길의 발견', '늘 걷던 길에서 한 골목만 더 가 보세요. 단골이 될 작은 가게를 만날지도 몰라요.'],
  ['좋은 짝꿍', '처음엔 어색했던 사람과 웃을 일이 많아져요. 둘이서 시작한 일이 제법 커지겠어요.'],
  ['취미 부자', '가볍게 따라 해 본 일이 한 해의 낙이 돼요. 서툰 첫 작품은 꼭 사진으로 남겨 두세요.'],
  ['기다리던 한마디', '긴장했던 자리에서 반가운 답을 듣겠어요. 그날 같이 기뻐할 사람을 미리 떠올려 보세요.'],
];
const musicKey = 'tree-music-2027';
const wishKey = 'tree-wish-2027';
function readWish() {
  try { return localStorage.getItem(wishKey) || ''; } catch { return ''; }
}

type WishBoard = { recent: string[]; mine: string };
const wishesUrl = '/points/cookie-tree/wishes';

function wishBrowserKey() {
  const key = 'tree-wish-browser-2027';
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    const created = crypto.randomUUID();
    localStorage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export default function TreeExtras() {
  const dialog = useRef<HTMLDialogElement>(null);
  const sound = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [panel, setPanel] = useState('wish');
  const [browserKey] = useState(wishBrowserKey);
  const [board, setBoard] = useState<WishBoard | null>(null);
  const [text, setText] = useState(readWish);
  const [busy, setBusy] = useState(false);
  const [wishError, setWishError] = useState('');
  const [message, setMessage] = useState('');
  const [fortune, setFortune] = useState(() => Math.floor(Math.random() * fortunes.length));
  function open(kind: string) {
    setPanel(kind);
    setMessage('');
    dialog.current.showModal();
    if (kind === 'wish' && !busy) void loadWishes();
  }
  async function loadWishes() {
    setBusy(true);
    setWishError('');
    try {
      const { data } = await api.get<WishBoard>(wishesUrl, { headers: { 'X-Wish-Key': browserKey } });
      setBoard(data);
      setText(data.mine || readWish());
    } catch {
      setWishError('소원을 불러오지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }
  async function save(value: string) {
    if (busy || !board) return;
    setBusy(true);
    setWishError('');
    const config = { headers: { 'X-Wish-Key': browserKey } };
    try {
      const response = value
        ? await api.put<WishBoard>(wishesUrl, { text: value }, config)
        : await api.delete<WishBoard>(wishesUrl, config);
      setBoard(response.data);
      setText(response.data.mine);
      try { localStorage.removeItem(wishKey); } catch { /* 기존 초안 삭제는 선택적이다. */ }
    } catch (error) {
      const response = (error as { response?: { status?: number; data?: { error?: string } } }).response;
      setWishError(response?.status === 422 ? response.data?.error || '사용할 수 없는 표현이 있어요.'
          : '소원을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }
  const enabled = useRef(true);
  useEffect(() => {
    const track = sound.current;
    try { enabled.current = localStorage.getItem(musicKey) !== 'off'; } catch { /* 기본값 유지 */ }
    if (!enabled.current) return;
    track.volume = 0.35;
    const start = (event?: Event) => {
      if (!enabled.current || !track.paused) return;
      if (event?.target instanceof Element && event.target.closest('[data-tree-music]')) return;
      track.play().catch(() => { /* 사용자 조작이나 음악 버튼으로 재생할 수 있다. */ });
    };
    start();
    document.addEventListener('click', start, true);
    document.addEventListener('keydown', start, true);
    return () => {
      document.removeEventListener('click', start, true);
      document.removeEventListener('keydown', start, true);
      track.pause();
    };
  }, []);

  async function toggleSound() {
    const track = sound.current;
    enabled.current = track.paused;
    try { localStorage.setItem(musicKey, enabled.current ? 'on' : 'off'); } catch { /* 현재 탭에서만 유지 */ }
    if (!enabled.current) return track.pause();
    track.volume = 0.35;
    try { setMessage(''); await track.play(); }
    catch { setMessage('음악을 재생할 수 없어요.'); }
  }
  return <>
    <div className="ct-extras">
      <button onClick={() => open('wish')}>☆ 소원 빌기</button>
      <button onClick={() => open('fortune')}>✧ 새해 운세</button>
      <button data-tree-music="" aria-pressed={playing} onClick={toggleSound}>♫ 음악 {playing ? '끄기' : '켜기'}</button>
    </div>
    <audio ref={sound} src="/cookie/winter.mp3" preload="none" loop onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
    {message && <div role="status">{message}</div>}
    <dialog className="ct-dialog" ref={dialog} aria-labelledby="extra-title" onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="ct-sheet">
        <button className="ct-close" aria-label="닫기" onClick={() => dialog.current.close()}><LineIcon name="close" /></button>
        <div className="ct-stamp" aria-hidden="true">★</div>
        {panel === 'wish' ? <>
          <h2 id="extra-title">2027년, 어떤 소원을 빌까요?</h2>
          {board && <form onSubmit={e => { e.preventDefault(); if (text.trim()) void save(text.trim()); }}>
            <textarea value={text} maxLength={120} rows={3} aria-label="새해 소원" onChange={e => setText(e.target.value)} placeholder="올해 꼭 이루고 싶은 일은…" disabled={busy} />
            <p>등록하면 누구나 소원을 볼 수 있어요. 이름과 연락처는 적지 말아 주세요. 등록한 브라우저에서 수정하거나 지울 수 있어요.</p>
            <button className="ct-primary" disabled={busy || !text.trim() || text.trim() === board.mine}>{board.mine ? '공개 소원 수정' : '소원 공개하기'}</button>
            {board.mine && <button type="button" className="ct-next" disabled={busy} onClick={() => void save('')}>내 소원 지우기</button>}
          </form>}
          {busy && <p role="status">소원을 불러오는 중이에요.</p>}
          {wishError && <p role="alert">{wishError}</p>}
          {!board && wishError && <button className="ct-next" onClick={() => void loadWishes()}>다시 불러오기</button>}
          <h3>친구들의 소원</h3>
          {board?.recent.length ? <ul className="ct-wish-list">
            {board.recent.map((wish, i) => <li key={i}>{wish}</li>)}
          </ul> : board && <p>아직 공개된 소원이 없어요.</p>}
        </> : <>
          <span className="ct-label">재미로 보는 2027년 운세</span>
          <h2 id="extra-title">{fortunes[fortune][0]}</h2>
          <p>{fortunes[fortune][1]}</p>
          <button className="ct-primary" onClick={() => setFortune((fortune + 1 + Math.floor(Math.random() * (fortunes.length - 1))) % fortunes.length)}>한 번 더 뽑기</button>
        </>}
      </div>
    </dialog>
  </>;
}
