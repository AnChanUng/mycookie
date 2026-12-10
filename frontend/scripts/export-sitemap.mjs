// 검색 엔진용 사이트맵(public/sitemap.xml)을 src/seo.js의 공개 화면 목록과 기업 문제집에서 만든다.
// 권한으로 막는 화면(RoleGate)과 개인 화면은 seo.js 목록에 없으므로 들어가지 않는다.
//   만들기: npm run seo:sitemap
//   검사:   npm run check:sitemap (파일이 목록과 다르거나 막아야 할 경로가 들어가면 실패)
import { readFileSync, writeFileSync } from 'node:fs';
import { SITE_URL, seoFor, sitemapPaths } from '../src/seo.js';
import { COMPANIES, companyPath, hubOf } from '../src/data/examQuestions.js';

const file = new URL('../public/sitemap.xml', import.meta.url);
const PRIORITY = { '/': '1.0', '/cs': '0.9', '/notes': '0.9', '/web-essentials': '0.9', '/exam': '0.8', '/topics': '0.8', '/intro': '0.7', '/certifications': '0.7' };

// 기업 문제집은 메뉴가 쓰는 주소로 넣는다(옛 메뉴로 넘겨 주는 주소는 뺀다)
const companies = COMPANIES.filter(c => c.ready && hubOf(c) !== 'ssafy').map(companyPath);
const paths = [...new Set([...sitemapPaths(), ...companies])];

const blocked = paths.filter(p => !seoFor(p).index);
if (blocked.length) {
  console.error(`검색에서 막는 경로가 사이트맵에 들어갔습니다: ${blocked.join(', ')}`);
  process.exit(1);
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- scripts/export-sitemap.mjs가 만든다. 손으로 고치지 말고 src/seo.js를 고친 뒤 npm run seo:sitemap -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(p => `  <url><loc>${SITE_URL}${p}</loc><priority>${PRIORITY[p] || '0.5'}</priority></url>`).join('\n')}
</urlset>
`;

if (process.argv.includes('--check')) {
  const current = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (current !== xml) {
    console.error('public/sitemap.xml이 src/seo.js 목록과 다릅니다. npm run seo:sitemap으로 다시 만들어 주세요.');
    process.exit(1);
  }
  console.log(`사이트맵 검사 통과: 공개 주소 ${paths.length}개`);
} else {
  writeFileSync(file, xml);
  console.log(`public/sitemap.xml에 공개 주소 ${paths.length}개를 적었습니다.`);
}
