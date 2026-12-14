// 브라우저 전역에 붙는 값 중 표준 DOM 타입에 없는 것

type TossRequest = Record<string, unknown>;

interface TossPaymentsInstance {
  payment(options: { customerKey: string }): { requestPayment(request: TossRequest): Promise<unknown> };
  widgets(options: { customerKey: string }): {
    setAmount(amount: TossRequest): Promise<unknown>;
    renderPaymentMethods(options: TossRequest): Promise<unknown>;
    renderAgreement(options: TossRequest): Promise<unknown>;
    requestPayment(request: TossRequest): Promise<unknown>;
  };
}

interface Window {
  // 토스 결제 SDK(스크립트로 불러온다)
  TossPayments?: (clientKey: string) => TossPaymentsInstance;
  // 예전 Safari의 접두어 붙은 오디오 API
  webkitAudioContext?: typeof AudioContext;
  webkitOfflineAudioContext?: typeof OfflineAudioContext;
  // 카카오 공유 SDK
  Kakao?: KakaoSdk;
}

// 카카오 JavaScript SDK(공유하기). 화면이 쓰는 기능만 적는다
interface KakaoSdk {
  isInitialized(): boolean;
  init(key: string): void;
  Share?: { sendDefault?: (options: Record<string, unknown>) => void };
}
