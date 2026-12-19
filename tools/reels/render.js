// timeline.json을 page.html에 넣어 프레임을 찍고 narration.wav와 합쳐 mp4를 만든다
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const dir = path.join(__dirname, 'out', process.argv[2]); const tl = JSON.parse(fs.readFileSync(dir + '/timeline.json')); const FPS = 30, W = 4;
const still = process.argv[3] === 'still' ? process.argv.slice(4).map(Number) : null;
const cover = process.argv[3] === 'cover';
(async () => {
  const b = await chromium.launch(); const n = Math.ceil(tl.total * FPS); fs.mkdirSync(dir + '/f', { recursive: true });
  const worker = async k => { const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
    await p.goto('file://' + path.resolve(__dirname, 'page.html')); await p.evaluate(t => init(t), tl);
    if (cover) { // 사이트 카드용 표지: 제목 장면만, 자막과 진행 막대 없이 216x384
      await p.evaluate(() => { setT(1.2); for (const id of ['cap', 'bar']) document.getElementById(id).style.display = 'none'; const s = document.querySelector('.scene'); s.style.top = '700px'; s.style.transformOrigin = 'top left'; s.style.transform = 'scale(1.15)'; document.getElementById('top').style.top = '600px'; });
      await p.screenshot({ path: `${dir}/cover.png` });
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', `${dir}/cover.png`, '-vf', 'scale=216:384:flags=lanczos', '-quality', '82', `${dir}/cover.webp`]); return; }
    if (still) { for (const t of still) { await p.evaluate(x => setT(x), t); await p.screenshot({ path: `${dir}/still-${t}.png` }); } return; }
    for (let i = k; i < n; i += W) { await p.evaluate(x => setT(x), i / FPS); await p.screenshot({ path: `${dir}/f/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93 }); } };
  await Promise.all(still || cover ? [worker(0)] : Array.from({ length: W }, (_, k) => worker(k))); await b.close();
  if (still || cover) return;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', FPS, '-i', `${dir}/f/%05d.jpg`, '-i', `${dir}/narration.wav`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', `${dir}/${tl.id}.mp4`].map(String));
  console.log('done', `${dir}/${tl.id}.mp4`);
})();
