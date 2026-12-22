import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// 링크를 눌러 다른 화면으로 가면 새 화면을 맨 위부터 보여 준다.
// 뒤로 가기, 앞으로 가기(POP)는 브라우저가 둔 자리를 그대로 두고, #으로 화면 안 특정 칸을 가리키는 주소도 건드리지 않는다.
// 같은 화면에서 주소 값(?탭=, ?회사= 같은)만 바뀔 때는 보던 자리를 지킨다
export default function ScrollToTop(): null {
  const { pathname, hash } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (type === 'POP' || hash) return;
    // 새 화면을 그리기 전에 옮겨 첫 장면부터 맨 위가 보이게 한다. html에 scroll-behavior: smooth가 걸려 있어, 부드럽게 올라가다 새 화면이 그려지며 멈추지 않게 바로 옮긴다
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hash나 이동 방식만 바뀔 때는 보던 자리를 지켜야 해서 화면 주소가 바뀔 때만 돈다
  }, [pathname]);
  return null;
}
