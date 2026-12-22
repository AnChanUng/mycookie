import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contentDir = path.resolve(__dirname, '..', 'content');

const categories = [
  { id: 1, name: '데이터베이스', slug: 'database', description: 'Database concepts and SQL', displayOrder: 1, iconEmoji: '🗄️' },
  { id: 2, name: '자료구조', slug: 'data-structure', description: 'Data structures', displayOrder: 2, iconEmoji: '🏗️' },
  { id: 3, name: '운영체제', slug: 'operating-system', description: 'Operating system concepts', displayOrder: 3, iconEmoji: '🖥️' },
  { id: 4, name: '네트워크', slug: 'network', description: 'Network and protocols', displayOrder: 4, iconEmoji: '🌐' },
  { id: 5, name: '알고리즘', slug: 'algorithm', description: 'Algorithms and problem solving', displayOrder: 5, iconEmoji: '⚡' },
  { id: 6, name: '소프트웨어공학', slug: 'software-engineering', description: 'Software engineering principles', displayOrder: 6, iconEmoji: '📐' },
  { id: 7, name: '스프링', slug: 'spring', description: 'Spring and Spring Boot', displayOrder: 7, iconEmoji: '🌱' },
  { id: 8, name: '자바', slug: 'java', description: 'Java programming language', displayOrder: 8, iconEmoji: '☕' },
  { id: 9, name: '쿠버네티스', slug: 'kubernetes', description: 'Kubernetes container orchestration', displayOrder: 9, iconEmoji: '⎈' },
  { id: 10, name: '도커', slug: 'docker', description: 'Docker containerization', displayOrder: 10, iconEmoji: '🐳' },
  { id: 11, name: '전공필기', slug: 'major-exam', description: '코스콤, 금융결제원', displayOrder: 11, iconEmoji: '📝' },
];

function parseFrontmatter(content) {
  const fm = {};
  if (!content.startsWith('---')) return fm;
  const end = content.indexOf('---', 3);
  if (end === -1) return fm;
  const lines = content.substring(3, end).trim().split('\n');
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.substring(0, idx).trim();
      let val = line.substring(idx + 1).trim();
      if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
      fm[key] = val;
    }
  }
  return fm;
}

function extractBody(content) {
  if (!content.startsWith('---')) return content;
  const end = content.indexOf('---', 3);
  return end === -1 ? content : content.substring(end + 3).trim();
}

function extractSection(body, sectionName) {
  const marker = '## ' + sectionName;
  let start = body.indexOf(marker);
  if (start === -1) return '';
  start = body.indexOf('\n', start);
  if (start === -1) return '';
  start++;
  const end = body.indexOf('\n## ', start);
  return end === -1 ? body.substring(start).trim() : body.substring(start, end).trim();
}

const catSlugToId = {};
categories.forEach(c => { catSlugToId[c.slug] = c.id; });

const catSlugToName = {};
categories.forEach(c => { catSlugToName[c.slug] = c.name; });

const questions = [];
let questionId = 1;

const dirs = fs.readdirSync(contentDir).filter(d => fs.statSync(path.join(contentDir, d)).isDirectory());

for (const dir of dirs.sort()) {
  const dirPath = path.join(contentDir, dir);
  const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.md')).sort();

  for (const file of files) {
    const filePath = path.join(dirPath, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const fm = parseFrontmatter(content);
    const body = extractBody(content);

    if (!fm.title) continue;

    const categorySlug = fm.category || 'database';
    const difficulty = (fm.difficulty || 'BASIC').toUpperCase();
    const tags = fm.tags || '';

    let questionContent = extractSection(body, '질문');
    let answerContent = extractSection(body, '답변');
    if (!questionContent) questionContent = body;
    if (!answerContent) answerContent = body;

    questions.push({
      id: questionId,
      title: fm.title,
      content: questionContent,
      answer: answerContent,
      difficulty,
      tags,
      categorySlug,
      categoryName: catSlugToName[categorySlug] || categorySlug,
      categoryId: catSlugToId[categorySlug] || 1,
      studyCount: 0,
      bookmarked: false,
    });
    questionId++;
  }
}

// 분류마다 한 파일씩 쓰고, hardcodedData.ts가 번호(id) 순서대로 이어 붙인다
const HEAD = '// generate-data.js가 content/ 자료로 만든다. 직접 고치지 않는다\n';
const outDir = path.join(__dirname, 'src', 'data', 'csQuestions');
const exportName = slug => `${slug.replace(/-(\w)/g, (_, c) => c.toUpperCase())}Questions`;
const groups = new Map();
for (const q of questions) groups.set(q.categorySlug, [...(groups.get(q.categorySlug) || []), q]);
if (JSON.stringify([...groups.values()].flat()) !== JSON.stringify(questions)) {
  throw new Error('같은 분류의 자료가 여러 폴더에 흩어져 있어 나눠 쓰면 번호 순서가 바뀝니다. content 폴더를 확인하세요.');
}
const slugs = [...groups.keys()];

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'categories.ts'), `${HEAD}export const categories = ${JSON.stringify(categories, null, 2)};\n`, 'utf-8');
for (const [slug, rows] of groups) {
  fs.writeFileSync(path.join(outDir, `${slug}.ts`), `${HEAD}export const ${exportName(slug)} = ${JSON.stringify(rows, null, 2)};\n`, 'utf-8');
}

const output = `// Auto-generated hardcoded data from content/ markdown files
// Generated: ${new Date().toISOString()}
// 분류마다 data/csQuestions/에 한 파일씩 둔다. 번호(id) 순서대로 이어 붙인다
import { categories } from './data/csQuestions/categories';
${slugs.map(slug => `import { ${exportName(slug)} } from './data/csQuestions/${slug}';`).join('\n')}

export const hardcodedCategories = categories;

export const hardcodedQuestions = [
${slugs.map(slug => `  ...${exportName(slug)},`).join('\n')}
];
`;

fs.writeFileSync(path.join(__dirname, 'src', 'hardcodedData.ts'), output, 'utf-8');
console.log(`Generated ${categories.length} categories and ${questions.length} questions.`);
