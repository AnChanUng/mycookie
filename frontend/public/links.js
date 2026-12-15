// 바로가기 모음(/links)의 공유 버튼. 휴대폰 공유 창을 열고, 없으면 주소를 복사한다
document.getElementById('share')?.addEventListener('click', async () => {
  const url = `${location.origin}/links`;
  try {
    if (navigator.share) { await navigator.share({ title: '마이쿠키', url }); return; }
    await navigator.clipboard.writeText(url);
    const toast = document.getElementById('toast');
    toast.hidden = false;
    setTimeout(() => { toast.hidden = true; }, 1800);
  } catch { /* 공유 창을 닫은 경우 */ }
});

// 방문 기록. 사이트 앱(track.ts)과 같은 익명 ID, 같은 /api/v1/track으로 보내 이용 현황에 /links 조회로 잡힌다.
// 인스타그램 앱 안 브라우저는 보낸 곳을 비워 보내므로 utm_source=ig면 instagram.com을 유입 경로로 적는다
(() => {
  try {
    let id = localStorage.getItem('visitor-id');
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem('visitor-id', id);
    }
    let referrer;
    if (!sessionStorage.getItem('ref-sent')) {
      sessionStorage.setItem('ref-sent', '1');
      const host = document.referrer ? new URL(document.referrer).host : '';
      const utm = new URLSearchParams(location.search).get('utm_source');
      referrer = host && host !== location.host ? host : (utm === 'ig' ? 'instagram.com' : undefined);
    }
    const device = window.matchMedia?.('(max-width: 768px)').matches ? 'mobile' : 'desktop';
    fetch('/api/v1/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: id, type: 'view', path: '/links', device, referrer }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* 기록 실패는 화면에 영향을 주지 않는다 */ }
})();
