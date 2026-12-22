import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** 창을 body 바로 아래에 그린다. 화면 없이 그리는 검사(react-test-renderer)에는 body가 없어 그 자리에 그린다 */
export const inBody = (node: ReactNode) => (typeof document !== 'undefined' && document.body ? createPortal(node, document.body) : node);
