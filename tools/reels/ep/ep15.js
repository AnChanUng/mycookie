// 15편 새 구성: 면접 단골 질문 → 탈락 답변 → 합격 답변 → 꼬리 질문
module.exports = {
  id: 'quiz-15-session-scale-out', no: 15, chip: '신입 백엔드 면접 단골 질문', voice: 'ko-KR-SunHiNeural', rate: '+15%',
  scenes: [
    { tag: '면접 단골 질문', head: '다중 서버<br><em>세션 관리</em>',
      body: `<div class="who" data-step="1">면접관</div><div class="q" data-step="1">서버를 두 대로 늘리면, 로그인 세션은 어떻게 관리하나요?</div>`,
      lines: ['신입 백엔드 면접 단골 질문입니다.', '서버를 두 대로 늘리면, 로그인 세션은 어떻게 관리하나요?'] },

    { tag: '탈락 답변', tagClass: 'bad', head: '이렇게 답하면<br><span class="r">떨어집니다</span>',
      body: `<div class="who right">지원자</div><div class="a">Redis 쓰면 됩니다.</div><div class="stamp">탈락</div>
        <div data-step="1"><div class="who" style="margin-top:30px">면접관</div><div class="q">왜요? 뭐가 문제였는데요?</div></div>`,
      lines: ['이렇게 답하면 떨어집니다. 레디스 쓰면 됩니다.', '무엇이 문제인지, 왜 레디스인지 설명이 없기 때문입니다.'] },

    { tag: '합격 답변 1', tagClass: 'good', head: '<span class="g">문제</span>부터<br>말한다',
      body: `<div class="lb">로드 밸런서</div>
        <div class="srv"><div class="box ok" data-step="1"><b>서버 A</b><p>세션 있음<br>로그인 유지</p></div>
          <div class="box no" data-step="2"><b>서버 B</b><p>세션 없음<br>로그인 풀림</p></div></div>
        <div class="note" data-step="1">세션은 서버 메모리에 저장된다</div>`,
      lines: ['합격 답변은 문제부터 말합니다.', '세션은 로그인을 처리한 서버의 메모리에 저장됩니다.', '그래서 다음 요청이 다른 서버로 가면, 세션이 없어 로그인이 풀립니다.'] },

    { tag: '합격 답변 2', tagClass: 'good', head: '<span class="g">선택지</span>를<br>비교한다',
      body: `
        <div class="opt" data-step="1"><b>1</b><div><h3>스티키 세션</h3><p>그 서버가 죽으면 세션도 사라진다</p></div></div>
        <div class="opt" data-step="2"><b>2</b><div><h3>세션 복제</h3><p>서버가 늘수록 복제 비용이 커진다</p></div></div>
        <div class="opt pick" data-step="3"><b>3</b><div><h3>세션 저장소 (Redis)</h3><p>어느 서버로 가도 같은 세션을 읽는다</p></div></div>`,
      lines: ['해결 방법은 세 가지입니다.', '같은 사용자를 늘 같은 서버로 보내는 스티키 세션은, 그 서버가 죽으면 세션도 사라집니다.', '서버끼리 세션을 복제하면, 서버가 늘수록 복제 비용이 커집니다.', '세션을 레디스 같은 외부 저장소에 모으면, 어느 서버로 가도 같은 세션을 읽습니다.'] },

    { tag: '합격 답변 3', tagClass: 'good', head: '<span class="g">고른 이유</span>를<br>말한다',
      body: `<div class="who right">지원자</div><div class="a">세션 저장소를 고르겠습니다.</div>
        <div class="ans" data-step="1"><b>1</b><p>서버를 자유롭게 <em>늘리고 줄일</em> 수 있다</p></div>
        <div class="ans" data-step="1"><b>2</b><p>세션 만료를 <em>TTL</em>로 관리한다</p></div>`,
      lines: ['그래서 저는 세션 저장소를 고르겠습니다.', '서버를 자유롭게 늘리고 줄일 수 있고, 세션 만료도 TTL로 쉽게 관리되기 때문입니다.'] },

    { tag: '꼬리 질문', head: '<em>Redis가 죽으면요?</em>',
      body: `<div class="who">면접관</div><div class="q">그 Redis가 죽으면 어떻게 되죠?</div>
        <div data-step="1"><div class="who right" style="margin-top:26px">지원자</div><div class="a">전원 로그아웃됩니다. 그래서 복제본을 두고 장애 시 자동 전환되게 구성합니다.</div></div>`,
      lines: ['꼬리 질문도 준비하세요. 그 레디스가 죽으면요?', '모든 사용자가 로그아웃되니, 복제본을 두고 장애 시 자동 전환되게 구성한다고 답하면 됩니다.'] },

    { tag: '한 줄 정리', head: '답변 순서는<br><em>문제 → 선택지 → 이유</em>',
      body: `<div class="ans"><b>1</b><p>세션은 <em>서버 메모리</em>에 있어 서버가 늘면 깨진다</p></div>
        <div class="ans"><b>2</b><p>스티키, 복제, <em>세션 저장소</em>를 비교한다</p></div>
        <div class="ans"><b>3</b><p>저장소를 고른 이유와 <em>장애 대비</em>까지</p></div>`,
      lines: ['정리하면, 문제, 선택지, 고른 이유 순서로 답하세요.'] },
  ],
};
