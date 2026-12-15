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
