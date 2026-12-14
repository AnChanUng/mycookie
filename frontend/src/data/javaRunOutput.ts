// Main.java(javaPracticeFile.js)가 찍은 출력을 테스트 케이스별 결과로 바꾼다.
// 채점 서버가 생기면 같은 모양({ status, cases, message })으로 돌려주면 화면은 그대로 쓴다.
export function parseJavaOutput(text, caseCount) {
  const output = text.replace(/\r\n?/g, '\n').trim();
  const cases = Array.from({ length: caseCount }, (_, index) => ({ index, passed: null, expected: '', actual: '' }));
  if (!output) return { status: 'empty', cases, message: '' };

  let current = null;
  for (const line of output.split('\n')) {
    const caseLine = line.match(/^Case (\d+): (PASS|FAIL)\s*$/);
    if (caseLine) {
      current = cases[Number(caseLine[1]) - 1] ?? null;
      if (current) current.passed = caseLine[2] === 'PASS';
      continue;
    }
    const detail = line.match(/^\s+(Expected|Actual):\s?(.*)$/);
    if (detail && current) current[detail[1] === 'Expected' ? 'expected' : 'actual'] = detail[2];
  }

  if (/\berror:|컴파일 오류|cannot find symbol/i.test(output) && cases.every(item => item.passed === null)) {
    return { status: 'compile', cases, message: output };
  }
  const crashed = output.match(/^(Exception in thread .*|.*(?:Exception|Error)(?::.*)?)$/m);
  if (crashed && cases.some(item => item.passed === null)) {
    return { status: 'runtime', cases, message: output };
  }
  if (cases.some(item => item.passed === null)) return { status: 'partial', cases, message: output };
  return { status: cases.every(item => item.passed) ? 'passed' : 'failed', cases, message: output };
}
