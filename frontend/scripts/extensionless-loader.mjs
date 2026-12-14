// Vite는 './foo' 같은 확장자 없는 상대 경로를 알아서 찾아 주지만 Node는 그러지 않는다.
// 문제은행 검사 스크립트가 src의 데이터 모듈을 그대로 읽을 수 있도록 '.ts', '.js'를 차례로 붙여 다시 시도한다.
// src는 TypeScript라 Node의 타입 제거(type stripping)로 .ts를 그대로 읽는다(.tsx는 Vite ssrLoadModule로 읽는다).
import { register } from 'node:module';

const EXTENSIONS = ['.ts', '.js'];

export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    const relative = specifier.startsWith('./') || specifier.startsWith('../');
    if (!relative || /\.(ts|js|mjs|json)$/.test(specifier)) throw err;
    for (const ext of EXTENSIONS) {
      try {
        return await nextResolve(`${specifier}${ext}`, context);
      } catch {
        // 다음 확장자를 시도한다
      }
    }
    throw err;
  }
}

// `node --import ./scripts/extensionless-loader.mjs` 로 쓰면 위 훅을 등록한다
if (!process.env.EXTENSIONLESS_LOADER_REGISTERED) {
  process.env.EXTENSIONLESS_LOADER_REGISTERED = '1';
  register(import.meta.url, import.meta.url);
}
