// 17편: 인덱스를 걸면 왜 빨라지나
const base = { chip: '신입 백엔드 면접 단골 질문', voice: 'ko-KR-SunHiNeural', rate: '+15%' };
module.exports = { ...base, id: 'quiz-17-index-why-fast', no: 17, scenes: [
  { tag: '면접 단골 질문', head: '인덱스<br><em>동작 원리</em>',
    body: `<div class="who" data-step="1">면접관</div><div class="q" data-step="1">인덱스를 걸면 왜 조회가 빨라지나요?</div>`,
    lines: ['신입 백엔드 면접 단골 질문입니다.', '인덱스를 걸면 왜 조회가 빨라지나요?'] },
  { tag: '탈락 답변', tagClass: 'bad', head: '이렇게 답하면<br><span class="r">떨어집니다</span>',
    body: `<div class="who right">지원자</div><div class="a">책의 목차 같은 거라서 빠릅니다.</div><div class="stamp">탈락</div>
      <div data-step="1"><div class="who" style="margin-top:30px">면접관</div><div class="q">어떤 구조길래 빠른 건데요?</div></div>`,
    lines: ['이렇게 답하면 떨어집니다. 책의 목차 같은 거라서 빠릅니다.', '비유만 있고, 어떤 구조라서 빠른지가 없기 때문입니다.'] },
  { tag: '합격 답변 1', tagClass: 'good', head: '<span class="g">구조</span>부터<br>말한다',
    body: `<div class="srv"><div class="box no" data-step="1"><b>인덱스 없음</b><p>테이블 전체 읽기<br>100만 행</p></div>
        <div class="box ok" data-step="2"><b>인덱스 있음</b><p>B+Tree 탐색<br>3~4단계</p></div></div>
      <div class="note" data-step="2">값을 정렬해 둔 트리라서 빠르다</div>`,
    lines: ['합격 답변은 구조부터 말합니다.', '인덱스가 없으면, 조건에 맞는 행을 찾으려고 테이블 전체를 읽습니다.', '인덱스는 값을 정렬해 둔 B 트리 구조라서, 루트에서 몇 단계만 내려가면 원하는 값을 찾습니다.', '정렬되어 있어서 범위 검색과 정렬에도 그대로 쓰입니다.'] },
  { tag: '합격 답변 2', tagClass: 'good', head: '<span class="g">비용</span>도<br>함께 말한다',
    body: `<div class="opt" data-step="1"><b>1</b><div><h3>쓰기가 느려진다</h3><p>INSERT, UPDATE, DELETE마다 인덱스도 수정</p></div></div>
      <div class="opt" data-step="2"><b>2</b><div><h3>저장 공간이 더 든다</h3><p>인덱스도 디스크에 따로 저장된다</p></div></div>`,
    lines: ['그리고 단점도 함께 말합니다.', '데이터를 넣고 고치고 지울 때마다 인덱스도 함께 수정해야 해서 쓰기가 느려지고,', '인덱스를 저장할 공간도 추가로 필요합니다.'] },
  { tag: '합격 답변 3', tagClass: 'good', head: '<span class="g">거는 기준</span>을<br>말한다',
    body: `<div class="srv" data-step="1"><div class="box ok"><b>걸기 좋은 컬럼</b><p>이메일, 주문 번호<br>값의 종류가 많다</p></div>
        <div class="box no"><b>효과 없는 컬럼</b><p>성별, 상태값<br>값의 종류가 적다</p></div></div>
      <div class="note" data-step="1">행을 많이 걸러 낼수록 효과가 크다</div>`,
    lines: ['그래서 아무 컬럼에나 걸지 않습니다.', '조회 조건에 자주 쓰이고, 값의 종류가 많아 행을 많이 걸러 내는 컬럼에 겁니다.', '성별처럼 값이 몇 종류뿐인 컬럼은 효과가 거의 없습니다.'] },
  { tag: '꼬리 질문', head: '<em>걸었는데<br>왜 안 타죠?</em>',
    body: `<div class="who">면접관</div><div class="q">인덱스를 걸었는데 왜 안 타죠?</div>
      <div data-step="1"><div class="who right" style="margin-top:26px">지원자</div><div class="a">컬럼을 함수로 가공했거나, 맞는 행이 너무 많아 옵티마이저가 전체 읽기를 고른 경우입니다.</div></div>`,
    lines: ['꼬리 질문도 준비하세요. 인덱스를 걸었는데 왜 안 타죠?', '컬럼을 함수로 가공했거나, 조건에 맞는 행이 너무 많으면 옵티마이저가 전체 읽기를 고른다고 답하면 됩니다.'] },
  { tag: '한 줄 정리', head: '답변 순서는<br><em>구조 → 비용 → 기준</em>',
    body: `<div class="ans"><b>1</b><p><em>정렬된 트리</em>라서 몇 단계 만에 찾는다</p></div>
      <div class="ans"><b>2</b><p>대신 <em>쓰기</em>와 <em>저장 공간</em>에 비용이 든다</p></div>
      <div class="ans"><b>3</b><p>자주 조회하고 <em>값의 종류가 많은</em> 컬럼에 건다</p></div>`,
    lines: ['정리하면, 구조, 비용, 거는 기준 순서로 답하세요.'] },
] };
