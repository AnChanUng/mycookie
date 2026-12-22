let loading: Promise<KakaoSdk> | undefined;

export function loadKakaoShare(key: string): Promise<KakaoSdk> {
  if (!loading) {
    loading = new Promise<KakaoSdk>((resolve, reject) => {
      const ready = () => {
        try {
          const kakao = window.Kakao;
          if (!kakao.isInitialized()) kakao.init(key);
          if (typeof kakao.Share?.sendDefault !== 'function') throw new Error('Kakao Share unavailable');
          resolve(kakao);
        } catch (error) {
          reject(error);
        }
      };
      if (window.Kakao) {
        ready();
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js';
      script.integrity = 'sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj';
      script.crossOrigin = 'anonymous';
      script.onload = ready;
      script.onerror = () => { script.remove(); reject(new Error('Kakao SDK unavailable')); };
      document.head.appendChild(script);
    }).catch(error => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}
