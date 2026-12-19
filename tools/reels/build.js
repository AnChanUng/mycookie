// 한 편을 끝까지 만든다: node build.js ep/ep15.js  →  out/<id>/<id>.mp4, out/<id>/cover.webp
const { execFileSync } = require('child_process'); const path = require('path');
const file = process.argv[2]; if (!file) { console.error('사용법: node build.js ep/ep15.js'); process.exit(1); }
const run = (...a) => execFileSync('node', a, { stdio: 'inherit', cwd: __dirname });
const { id } = require(path.resolve(file));
run('audio.js', path.resolve(file)); run('render.js', id); run('render.js', id, 'cover');
