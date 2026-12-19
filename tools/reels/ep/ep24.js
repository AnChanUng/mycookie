const { mk, box, srv, opt, note } = require('./mk');
module.exports = mk({ id: 'quiz-24-isolation-level', no: 24, title: '트랜잭션<br><em>격리 수준</em>',
  q: '트랜잭션 격리 수준을 설명해 보세요.',
  fail: '네 가지가 있고, 높을수록 안전합니다.', why: '각 단계가 무엇을 막는지가 없기 때문입니다.', follow: '뭐가 안전해지는데요?',
  pass: [
    { key: '정의', rest: '부터<br>말한다', body: note('동시에 도는 트랜잭션끼리', 1) + note('서로의 변경을 어디까지 보는가', 1),
      lines: ['합격 답변은 정의부터 말합니다.', '격리 수준은 동시에 실행되는 트랜잭션이, 서로의 변경을 어디까지 볼 수 있는지를 정합니다.'] },
    { key: '막는 문제', rest: '를<br>단계별로', body: opt(1, 'READ COMMITTED', 'Dirty Read를 막는다', 1, true) + opt(2, 'REPEATABLE READ', 'Non-Repeatable Read를 막는다', 2, true) + opt(3, 'SERIALIZABLE', 'Phantom Read까지 막는다', 3, true),
      lines: ['다음은 단계별로 막는 문제입니다.', '리드 커밋은, 커밋되지 않은 데이터를 읽는 더티 리드를 막고,||READ COMMITTED는 커밋되지 않은 데이터를 읽는 Dirty Read를 막고,', '리피터블 리드는, 같은 조회의 결과가 달라지는 문제를 막고,||REPEATABLE READ는 같은 조회의 결과가 달라지는 문제를 막고,', '시리얼라이저블은, 없던 행이 나타나는 팬텀 리드까지 막습니다.||SERIALIZABLE은 없던 행이 나타나는 Phantom Read까지 막습니다.'] },
    { key: '대가', rest: '를<br>말한다', body: note('격리가 높을수록 동시 처리량은 준다', 1) + srv(box('ok', 'MySQL 기본값', 'REPEATABLE READ', 2), box('ok', 'PostgreSQL 기본값', 'READ COMMITTED', 2)),
      lines: ['마지막으로 대가를 말합니다.', '격리 수준이 높을수록 동시에 처리할 수 있는 양이 줄어듭니다.', '그래서 보통 DB 기본값을 쓰고, MySQL은 리피터블 리드, PostgreSQL은 리드 커밋입니다.||그래서 보통 DB 기본값을 쓰고, MySQL은 REPEATABLE READ, PostgreSQL은 READ COMMITTED입니다.'] },
  ],
  tail: { head: 'MySQL에서<br>팬텀 리드는요?', q: 'MySQL은 REPEATABLE READ에서 팬텀 리드가 생기나요?', qSay: 'MySQL은 리피터블 리드에서 팬텀 리드가 생기나요?', a: '일반 조회는 MVCC 스냅샷으로, 잠금 조회는 넥스트 키 락으로 대부분 막습니다.', say: '일반 조회는 MVCC 스냅샷으로, 잠금 조회는 넥스트 키 락으로 대부분 막는다고 답하면 됩니다.' },
  sum: { order: '정의 → 막는 문제 → 대가', say: '정리하면, 정의, 단계별로 막는 문제, 대가 순서로 답하세요.', items: ['서로의 변경을 <em>어디까지 보는지</em>의 기준', '<em>Dirty, Non-Repeatable, Phantom</em> 순으로 막는다', '높을수록 <em>동시 처리량</em>이 준다'] } });
