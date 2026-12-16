// 홈서버가 꺼졌을 때만 보여 주는 점검 안내(Cloudflare Worker).
// 평소에는 요청을 그대로 홈서버(터널)로 넘기고, 홈서버가 응답하지 못하면(502, 504, 520~530, 연결 실패. 백엔드가 일부러 내는 503은 그대로 둔다)
// 화면 요청에는 점검 안내 HTML을, API 요청에는 {code, error} 모양의 503을 돌려준다.
// 홈서버가 살아 있으면 아무것도 바꾸지 않는다. 장애 때만 경로를 걸고, 복구 뒤 경로를 지워도 된다(docs/homeserver.md).
const DOWN = new Set([502, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530]);

const PAGE = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>마이쿠키 서버 점검 중</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#f2f3f7;color:#111827;font-family:Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Segoe UI',sans-serif}
main{min-height:100%;display:grid;place-items:center;padding:24px}
.card{max-width:420px;width:100%;padding:32px 24px;border-radius:20px;background:#fff;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.06)}
.icon{font-size:44px}
h1{margin:12px 0 8px;font-size:21px;font-weight:800;letter-spacing:-.02em;word-break:keep-all}
p{margin:0;color:#4b5563;font-size:15px;line-height:1.6;word-break:keep-all}
a{display:inline-block;margin-top:20px;padding:12px 18px;border-radius:12px;background:#6366f1;color:#fff;font-weight:700;text-decoration:none}
</style>
</head>
<body>
<main>
  <div class="card">
    <div class="icon" aria-hidden="true">🍪</div>
    <h1>마이쿠키 서버를 새로 단장하고 있어요</h1>
    <p>잠시 서버 점검 중이라 사이트를 열 수 없어요.<br />푼 문제와 기록은 안전하게 남아 있어요. 조금 뒤에 다시 와 주세요.</p>
    <a href="https://cookie.tistory.com" rel="noopener">개발 블로그 보러 가기</a>
  </div>
</main>
</body>
</html>`;

function down(request) {
  const url = new URL(request.url);
  const headers = { 'Cache-Control': 'no-store', 'Retry-After': '300' };
  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ code: 'SERVICE_UNAVAILABLE', error: '서버 점검 중이에요. 잠시 뒤에 다시 시도해 주세요.' }), {
      status: 503,
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
  return new Response(PAGE, { status: 503, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

export default {
  async fetch(request) {
    try {
      const response = await fetch(request);
      return DOWN.has(response.status) ? down(request) : response;
    } catch {
      return down(request);
    }
  },
};
