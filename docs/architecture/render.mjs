// 구조도 SVG를 PNG로 만든다(README용, 2배 해상도). 이름을 빼면 architecture. ERD는 README의 Mermaid로 그린다
//   node docs/architecture/render.mjs <Pretendard woff2 폴더> [architecture]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const fontDir = process.argv[2];
const name = process.argv[3] || 'architecture';
const svg = readFileSync(join(here, `${name}.svg`), 'utf8');
const face = fontDir
  ? [500, 600, 700, 800].map(w => {
    const file = { 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold' }[w];
    return `@font-face{font-family:Pretendard;font-weight:${w};src:url(${pathToFileURL(join(fontDir, `Pretendard-${file}.woff2`))})}`;
  }).join('')
  : '';
const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
await page.setContent(`<style>${face}html,body{margin:0}</style>${svg}`);
await page.evaluate(() => document.fonts.ready);
await page.locator('svg').first().screenshot({ path: join(here, `${name}.png`) });
await browser.close();
console.log(join(here, `${name}.png`));
