// 화면이 style로 CSS 사용자 속성(--tone, --i 등)을 넘길 수 있게 한다
import 'react';

declare module 'react' {
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined;
  }
}
