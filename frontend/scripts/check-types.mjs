// 타입을 다 채운 폴더에 암묵적 any가 다시 생기지 않게 막는다.
// tsc는 include 밖이라도 가져다 쓴 파일의 오류까지 함께 알리므로, 설정 파일을 나누는 대신 결과에서 끝난 폴더만 골라 본다
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DONE = [/^src\/[^/]+\.tsx?$/, /^src\/(hooks|types|components)\//];
// 아직 채우지 않은 파일. 다 채우면 여기서 지운다
const TODO = [/^src\/components\/(Layout|LineIcon|StudyCount|DirectChat|ProfilePopover)\.tsx$/, /Notification[^/]*$/];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const { stdout, stderr, status, error } = spawnSync(process.execPath, [tsc, '--noEmit', '-p', 'tsconfig.json', '--noImplicitAny', '--pretty', 'false'],
  { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const problems = (stdout || '').split(/\r?\n/).filter(line => /error TS\d+/.test(line));
const fileOf = line => line.match(/^(.+?)\(\d+,\d+\): error TS/)?.[1].replaceAll('\\', '/');

// 설정이 잘못되거나 tsc가 돌지 못하면 파일 이름 없는 오류만 나온다. 통과로 보지 않는다
if (error || (status !== 0 && !problems.length)) {
  console.error(error || stderr || stdout || `tsc exited with ${status}`);
  process.exit(1);
}
const failed = problems.filter(line => {
  const file = fileOf(line);
  return !file || (DONE.some(re => re.test(file)) && !TODO.some(re => re.test(file)));
});
if (failed.length) {
  console.error(`${failed.join('\n')}\n\nType check failed: ${failed.length} errors in finished folders (hooks, components, src/*.ts).`);
  process.exit(1);
}
console.log(`Type check passed: no implicit any in finished folders (${problems.length} errors left elsewhere).`);
