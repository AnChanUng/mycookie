// 16편: 프로세스와 스레드의 차이
const base = { chip: '신입 백엔드 면접 단골 질문', voice: 'ko-KR-SunHiNeural', rate: '+15%' };
module.exports = { ...base, id: 'quiz-16-process-thread', no: 16, scenes: [
  { tag: '면접 단골 질문', head: '<em>프로세스 vs 스레드</em>',
    body: `<div class="who" data-step="1">면접관</div><div class="q" data-step="1">프로세스와 스레드의 차이를 설명해 보세요.</div>`,
    lines: ['신입 백엔드 면접 단골 질문입니다.', '프로세스와 스레드의 차이를 설명해 보세요.'] },
  { tag: '탈락 답변', tagClass: 'bad', head: '이렇게 답하면<br><span class="r">떨어집니다</span>',
    body: `<div class="who right">지원자</div><div class="a">프로세스는 실행 중인 프로그램이고, 스레드는 그 안의 작업 단위입니다.</div><div class="stamp">탈락</div>
      <div data-step="1"><div class="who" style="margin-top:30px">면접관</div><div class="q">그래서 뭐가 다른데요?</div></div>`,
    lines: ['이렇게 답하면 떨어집니다. 프로세스는 실행 중인 프로그램이고, 스레드는 그 안의 작업 단위입니다.', '정의만 외웠을 뿐, 무엇이 다른지가 없기 때문입니다.'] },
  { tag: '합격 답변 1', tagClass: 'good', head: '<span class="g">메모리</span>부터<br>말한다',
    body: `<div class="card" data-step="1"><div class="label">프로세스 = 독립된 메모리 공간</div>
        <div class="srv" data-step="2"><div class="box ok"><b>코드</b><p>공유</p></div><div class="box ok"><b>데이터</b><p>공유</p></div><div class="box ok"><b>힙</b><p>공유</p></div></div>
        <div class="srv" data-step="2" style="margin-top:22px"><div class="box no"><b>스택</b><p>스레드 1</p></div><div class="box no"><b>스택</b><p>스레드 2</p></div><div class="box no"><b>스택</b><p>스레드 3</p></div></div></div>
      <div class="note" data-step="2">스레드는 스택만 따로 가진다</div>`,
    lines: ['합격 답변은 메모리부터 말합니다.', '프로세스는 운영체제에게 독립된 메모리 공간을 받습니다.', '스레드는 한 프로세스 안에서 코드, 데이터, 힙을 공유하고, 스택만 따로 가집니다.'] },
  { tag: '합격 답변 2', tagClass: 'good', head: '<span class="g">장단점</span>으로<br>잇는다',
    body: `<div class="card" data-step="1"><div class="label">프로세스</div><div class="srv"><div class="box ok"><b>안전</b><p>하나가 죽어도 남은 건 멀쩡</p></div><div class="box no"><b>무겁다</b><p>생성과 전환 비용이 크다</p></div></div></div>
      <div class="card" data-step="2"><div class="label">스레드</div><div class="srv"><div class="box ok"><b>가볍다</b><p>생성과 전환이 빠르다</p></div><div class="box no"><b>위험</b><p>동기화 문제, 하나의 오류가 전체로</p></div></div></div>`,
    lines: ['이 차이에서 장단점이 나옵니다.', '프로세스는 하나가 죽어도 다른 프로세스에 영향이 없지만, 만들고 전환하는 비용이 큽니다.', '스레드는 가볍고 전환이 빠르지만, 메모리를 공유해서 동기화 문제가 생기고, 하나의 오류가 전체를 죽일 수 있습니다.'] },
  { tag: '합격 답변 3', tagClass: 'good', head: '<span class="g">실무</span>와<br>연결한다',
    body: `<div class="who right" data-step="1">지원자</div><div class="a" data-step="1">톰캣 기반 스프링 서버는 요청마다 스레드 풀의 스레드를 하나씩 배정합니다.</div>
      <div class="note" data-step="1">그래서 공유 변수를 조심해야 한다</div>`,
    lines: ['여기에 실무를 연결하면 더 좋습니다.', '톰캣 기반 스프링 서버는 요청마다 스레드를 하나씩 배정하기 때문에, 공유 변수를 조심해야 한다고 말하세요.'] },
  { tag: '꼬리 질문', head: '<em>전환은 왜<br>스레드가 빠르죠?</em>',
    body: `<div class="who">면접관</div><div class="q">컨텍스트 스위칭은 왜 스레드가 더 빠르죠?</div>
      <div data-step="1"><div class="who right" style="margin-top:26px">지원자</div><div class="a">같은 프로세스의 스레드는 메모리 공간이 같아, 주소 공간을 바꾸지 않아도 됩니다.</div></div>`,
    lines: ['꼬리 질문도 준비하세요. 컨텍스트 스위칭은 왜 스레드가 더 빠르죠?', '같은 프로세스의 스레드끼리는 메모리 공간이 같아서, 주소 공간을 바꾸지 않아도 되기 때문입니다.'] },
  { tag: '한 줄 정리', head: '답변 순서는<br><em>메모리 → 장단점 → 실무</em>',
    body: `<div class="ans"><b>1</b><p>프로세스는 <em>독립된 메모리</em>, 스레드는 <em>스택만 따로</em></p></div>
      <div class="ans"><b>2</b><p>안전하지만 무겁다 vs 가볍지만 <em>동기화</em>가 필요하다</p></div>
      <div class="ans"><b>3</b><p>요청마다 스레드를 쓰는 <em>서버 구조</em>와 연결한다</p></div>`,
    lines: ['정리하면, 메모리 구조, 장단점, 실무 연결 순서로 답하세요.'] },
] };
