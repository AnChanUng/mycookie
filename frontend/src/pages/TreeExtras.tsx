import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api';
import LineIcon from '../components/LineIcon';

const fortunes = [
  {
    title: '먼저 연락하면 좋은 해',
    general: '문득 생각나는 친구가 있다면 먼저 안부를 물어보세요. 만나자는 얘기가 나올지도 몰라요.',
    career: '면접을 앞뒀다면 지난 프로젝트에서 내가 고친 부분 하나만 메모해 두세요.',
    money: '지난달에 한 번도 안 쓴 구독이 있는지 결제 내역을 확인해 보세요.',
    relationships: '친구에게 고마웠던 일이 있다면 그날 얘기를 꺼내 보세요.',
    health: '잠들기 직전까지 휴대폰을 보는 날이 많다면 오늘은 조금 일찍 내려놓으세요.',
    lucky: '연보라색, 손수건',
  },
  {
    title: '한 박자 쉬어 가는 해',
    general: '주말 하루쯤은 약속을 비워 두세요. 그날 하고 싶은 걸 해도 좋아요.',
    career: '새 기술이 궁금하다면 주말에 작은 기능 하나를 끝까지 만들어 보세요.',
    money: '비싼 물건은 장바구니에 넣고 하루 뒤에도 사고 싶은지 보세요.',
    relationships: '약속이 자꾸 밀리는 친구와는 점심시간에 커피 한 잔 어때요?',
    health: '오래 앉아 일했다면 점심 먹고 동네 한 바퀴 걸어 보세요.',
    lucky: '초록색, 따뜻한 차',
  },
  {
    title: '잘하던 일을 다시 꺼낼 해',
    general: '한동안 손이 안 갔던 취미가 있다면 주말에 한 번 다시 해 보세요.',
    career: '혼자 해결했던 버그가 있다면 원인과 고친 방법을 팀에 공유해 보세요.',
    money: '사고 싶은 물건이 있다면 바로 주문하기 전에 다른 가게 가격도 살펴보세요.',
    relationships: '친구와 둘 다 가 보고 싶었던 곳이 있다면 이번엔 날짜까지 잡아 보세요.',
    health: '바쁜 날에도 점심은 자리에 앉아서 천천히 챙겨 드세요.',
    lucky: '노란색, 오래 쓰던 노트',
  },
];

const musicKey = 'tree-music-2027';
const wishKey = 'tree-wish-2027';
function readWish() {
  try { return localStorage.getItem(wishKey) || ''; } catch { return ''; }
}

type WishBoard = { recent: string[]; mine: string; total: number };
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

export default function TreeExtras({ onWishCount }: { onWishCount: (total: number) => void }) {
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
  const [fortune, setFortune] = useState<number | null>(null);
  const reading = fortune === null ? null : fortunes[fortune];
  function open(kind: string) {
    setPanel(kind);
    setMessage('');
    dialog.current.showModal();
    if (kind === 'wish' && !busy) void loadWishes();
  }
  const loadWishes = useCallback(async () => {
    setBusy(true);
    setWishError('');
    try {
      const { data } = await api.get<WishBoard>(wishesUrl, { headers: { 'X-Wish-Key': browserKey } });
      setBoard(data);
      onWishCount(data.total);
      setText(data.mine || readWish());
    } catch {
      setWishError('소원을 불러오지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }, [browserKey, onWishCount]);
  useEffect(() => { void loadWishes(); }, [loadWishes]);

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
      onWishCount(response.data.total);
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
            <p>소원은 공개돼요. 이름이나 연락처는 빼 주세요. 올린 브라우저에서 수정하거나 지울 수 있어요.</p>
            <button className="ct-primary" disabled={busy || !text.trim() || text.trim() === board.mine}>{board.mine ? '공개 소원 수정' : '소원 공개하기'}</button>
            {board.mine && <button type="button" className="ct-next" disabled={busy} onClick={() => void save('')}>내 소원 지우기</button>}
          </form>}
          {busy && <p role="status">소원을 불러오는 중이에요.</p>}
          {wishError && <p role="alert">{wishError}</p>}
          {!board && wishError && <button className="ct-next" onClick={() => void loadWishes()}>다시 불러오기</button>}
          <h3>친구들의 소원{board ? ' ' + board.total.toLocaleString('ko-KR') + '개' : ''}</h3>
          {board && board.total > 500 && <p>최근 소원 500개를 보여드려요.</p>}
          {board?.recent.length ? <ul className="ct-wish-list">
            {board.recent.map((wish, i) => <li key={i}>{wish}</li>)}
          </ul> : board && <p>아직 공개된 소원이 없어요.</p>}
        </> : <>
          <span className="ct-label">재미로 보는 2027년 운세</span>
          <h2 id="extra-title">{reading ? reading.title : '나의 새해 운세'}</h2>
          {reading ? <div className="ct-fortune">
            <dl>
              <div><dt>총운</dt><dd>{reading.general}</dd></div>
              <div><dt>일과 취업</dt><dd>{reading.career}</dd></div>
              <div><dt>재물운</dt><dd>{reading.money}</dd></div>
              <div><dt>인연운</dt><dd>{reading.relationships}</dd></div>
              <div><dt>건강운</dt><dd>{reading.health}</dd></div>
              <div><dt>행운의 색과 아이템</dt><dd>{reading.lucky}</dd></div>
            </dl>
          </div> : <>
            <button className="ct-primary" onClick={() => setFortune(Math.floor(Math.random() * fortunes.length))}>내 운세 열어 보기</button>
          </>}
        </>}
      </div>
    </dialog>
  </>;
}
