// 대본의 각 줄을 음성으로 만들고 이어 붙여 narration.wav와 timeline.json을 만든다
const { execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const ep = require(path.resolve(process.argv[2])); const out = path.join(__dirname, 'out', ep.id); fs.mkdirSync(out + '/a', { recursive: true });
const LEAD = 0.3, GAP = 0.18, SCENE_GAP = 0.45, TAIL = 1.2;
const dur = f => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
let t = LEAD; const parts = []; const scenes = [];
const sil = d => parts.push(`anullsrc=r=48000:cl=mono,atrim=0:${d.toFixed(3)}`);
const inputs = [];
ep.scenes.forEach((s, si) => {
  const start = si === 0 ? 0 : t - SCENE_GAP / 2; const lines = [];
  s.lines.forEach((raw, li) => { const [say, cap] = raw.split('||');
    const mp3 = `${out}/a/${si}-${li}.mp3`, wav = `${out}/a/${si}-${li}.wav`;
    if (!fs.existsSync(wav) || fs.readFileSync(wav + '.txt', 'utf8') !== say + ep.voice + ep.rate) {
      execFileSync('python3', [path.join(__dirname, 'tts.py'), say, mp3, ep.voice, ep.rate], { stdio: 'inherit' });
      const trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02';
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp3, '-af', `${trim},areverse,${trim},areverse`, '-ar', '48000', '-ac', '1', wav]);
      fs.writeFileSync(wav + '.txt', say + ep.voice + ep.rate);
    }
    const d = dur(wav); lines.push({ say: cap || say, start: +t.toFixed(3), end: +(t + d).toFixed(3) }); inputs.push({ wav, at: t });
    t += d + (li === s.lines.length - 1 ? SCENE_GAP : GAP);
  });
  scenes.push({ tag: s.tag, tagClass: s.tagClass, head: s.head, body: s.body, start: +start.toFixed(3), lines });
});
const total = +(t - SCENE_GAP + TAIL).toFixed(3);
scenes.forEach((s, i) => s.end = i + 1 < scenes.length ? scenes[i + 1].start : total);
const args = ['-y', '-v', 'error']; inputs.forEach(i => args.push('-i', i.wav));
const f = inputs.map((i, k) => `[${k}]adelay=${Math.round(i.at * 1000)}[a${k}]`).join(';') + ';' + inputs.map((_, k) => `[a${k}]`).join('') + `amix=inputs=${inputs.length}:normalize=0,apad=whole_dur=${total},loudnorm=I=-16:TP=-1.5:LRA=11[o]`;
execFileSync('ffmpeg', [...args, '-filter_complex', f, '-map', '[o]', '-ar', '48000', `${out}/narration.wav`]);
fs.writeFileSync(`${out}/timeline.json`, JSON.stringify({ id: ep.id, no: ep.no, chip: ep.chip, total, scenes }));
console.log('total', total, 'sec;', scenes.map(s => `${s.tag} ${(s.end - s.start).toFixed(1)}`).join(' | '));
