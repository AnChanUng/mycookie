import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api';
import LineIcon from '../components/LineIcon';

const fortunes = [
  {
    title: '먼저 말을 건네는 해',
    general: '미뤄 둔 연락이 새 기회로 이어질 수 있어요. 떠오르는 사람이 있다면 짧게 안부를 전해 보세요.',
    career: '지난 프로젝트에서 바꾼 점 하나를 정리해 두세요. 지원서나 면접에서 꺼낼 이야기가 됩니다.',
    money: '작은 구독료부터 점검해 보세요. 자주 쓰는 것과 습관처럼 내는 것이 보일 거예요.',
    relationships: '마음에만 담아 둔 고마움을 말로 전해 보세요. 오랜 친구와 다시 가까워질 계기가 돼요.',
    health: '바쁜 날에도 잠들기 전 조명을 낮추고 화면을 쉬게 해 보세요.',
    lucky: '연보라색, 오후 산책',
  },
  {
    title: '속도를 조절하는 해',
    general: '일정을 꽉 채우기보다 빈 시간을 남기면 갑작스러운 기회에 움직이기 쉬워요.',
    career: '관심 있는 분야 하나를 골라 작게 만들어 보세요. 끝까지 마친 결과물이 방향을 잡아 줘요.',
    money: '큰 지출이 떠오르면 메모해 두고 다음 날 한 번 더 살펴보세요.',
    relationships: '약속을 잡기 어렵다면 가까운 곳에서 짧게 만나 보세요. 부담이 줄면 대화가 편해져요.',
    health: '앉아 있는 시간이 길다면 중간에 일어나 몸을 움직일 틈을 챙겨요.',
    lucky: '초록색, 따뜻한 차',
  },
  {
    title: '해 보던 일이 빛나는 해',
    general: '이미 익숙한 일에서 새 재미를 찾기 좋아요. 올해는 좋은 결과 하나를 기록으로 남겨 보세요.',
    career: '혼자 아는 해결 방법을 글이나 발표로 정리해 보세요. 협업할 때 강점이 드러나요.',
    money: '기다리던 물건이 있다면 가격과 필요한 시기를 함께 비교해 보세요.',
    relationships: '같은 관심사를 가진 사람과 소소한 계획을 세워 보세요. 만남이 꾸준해지기 쉬워요.',
    health: '몰입하는 날일수록 식사와 쉬는 시간을 일정에 넣어 보세요.',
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
            <p>등록하면 누구나 소원을 볼 수 있어요. 이름과 연락처는 적지 말아 주세요. 등록한 브라우저에서 수정하거나 지울 수 있어요.</p>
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
            <p>총운부터 일과 취업, 재물, 인연, 건강까지 새해의 흐름을 살펴보세요.</p>
            <button className="ct-primary" onClick={() => setFortune(Math.floor(Math.random() * fortunes.length))}>내 운세 열어 보기</button>
          </>}
        </>}
      </div>
    </dialog>
  </>;
}
