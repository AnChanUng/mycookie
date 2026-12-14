function javaLiteral(value, type) {
  if (type.endsWith('[]')) {
    const elementType = type.slice(0, -2);
    return `new ${type}{${value.map(item => javaLiteral(item, elementType)).join(', ')}}`;
  }
  if (type === 'long') return `${value}L`;
  return JSON.stringify(value);
}

export function javaPracticeFile(problem, source) {
  const cases = problem.samples.map(([args, expected], index) => {
    const params = args.map((arg, i) => javaLiteral(arg, problem.parameters[i])).join(', ');
    return `        check(${index + 1}, new Solution().solution(${params}), ${javaLiteral(expected, problem.returns)});`;
  });
  return `${source.trimEnd()}

public class Main {
    public static void main(String[] args) {
${cases.join('\n')}
        if (failures != 0) {
            System.exit(1);
        }
    }

    private static int failures;

    private static void check(int test, Object actual, Object expected) {
        boolean passed = java.util.Objects.deepEquals(actual, expected);
        System.out.println("Case " + test + ": " + (passed ? "PASS" : "FAIL"));
        if (!passed) {
            failures++;
            System.out.println("  Expected: " + display(expected));
            System.out.println("  Actual:   " + display(actual));
        }
    }

    private static String display(Object value) {
        String formatted = java.util.Arrays.deepToString(new Object[]{value});
        return formatted.substring(1, formatted.length() - 1);
    }
}
`;
}
