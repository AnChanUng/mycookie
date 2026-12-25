package com.csstudy.backend;

import com.csstudy.backend.service.JavaRunner;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

// 코딩 문제 채점기: 정상 코드는 실행되고, 파일 · 프로세스 · 환경변수 · 리플렉션은 실행 전에 막히는지 본다
class JavaRunnerTest {

    private final JavaRunner runner = new JavaRunner();

    private JavaRunner.Result run(String solution) {
        String main = """
                import java.util.*;
                import java.util.function.*;
                public class Main {
                    public static void main(String[] args) {
                        Supplier<Object> s = () -> new Solution().solution(new int[]{3, 1, 2});
                        System.out.println("@@" + Arrays.deepToString(new Object[]{s.get()}));
                    }
                }
                """;
        return runner.run(Map.of("Solution.java", solution, "Main.java", main), "Main");
    }

    @Test
    void ordinarySolutionRuns() {
        JavaRunner.Result r = run("""
                import java.util.*;
                import java.util.stream.*;
                class Solution {
                    record P(int a) {}
                    public int solution(int[] arr) {
                        List<Integer> list = Arrays.stream(arr).boxed().sorted().collect(Collectors.toList());
                        Map<String, Integer> m = new HashMap<>();
                        m.put("k" + list.get(0), new P(list.get(2)).a());
                        switch ("x") { case "x" -> m.merge("k1", 1, Integer::sum); default -> {} }
                        return m.get("k1");
                    }
                }
                """);
        assertEquals("ok", r.status(), r.message() + r.stderr() + r.errors());
        assertEquals("@@[4]", r.stdout().trim());
    }

    @Test
    void compileErrorsAreReported() {
        JavaRunner.Result r = run("class Solution { public int solution(int[] a) { return a.length } }");
        assertEquals("compile_error", r.status());
        assertFalse(r.errors().isEmpty());
        assertEquals("Solution.java", r.errors().get(0).file());
    }

    // 오류마다 파일, 줄, 설명을 나눠 돌려주고 소스 줄은 섞지 않는다
    @Test
    void eachCompileErrorKeepsItsLineAndDetail() {
        JavaRunner.Result r = run("class Solution {\n  public int solution(int[] a) {\n    int x = \"가\";\n    return missing;\n  }\n}");
        assertEquals("compile_error", r.status());
        assertEquals(java.util.List.of(3L, 4L), r.errors().stream().map(JavaRunner.Diagnostic::line).toList());
        assertTrue(r.errors().get(1).message().startsWith("cannot find symbol"), r.errors().toString());
        assertTrue(r.errors().get(1).message().contains("variable missing"), r.errors().toString());
        assertFalse(r.errors().get(1).message().contains("return missing"), r.errors().toString());
    }

    // 컴파일이 끝나지 않는 코드도 정해진 시간과 메모리 안에서 멈추고, 다음 채점은 그대로 된다
    @Test
    void oversizedCompilationIsStopped() {
        StringBuilder grow = new StringBuilder("class Solution { static final String A0 = \"0123456789abcdef\";\n");
        for (int i = 1; i < 26; i++) grow.append("static final String A").append(i).append(" = A").append(i - 1).append(" + A").append(i - 1).append(";\n");
        JavaRunner.Result r = run(grow + " public int solution(int[] a) { return 0; } }");
        assertEquals("compile_error", r.status());
        assertTrue(r.errors().isEmpty(), r.errors().toString());
        assertTrue(r.millis() < (JavaRunner.COMPILE_SECONDS + 5) * 1000L, "걸린 시간 " + r.millis());
        assertEquals("ok", run("class Solution { public int solution(int[] a) { return a.length; } }").status());
    }

    @Test
    void dangerousApisAreBlocked() {
        String[] bodies = {
                "try { Runtime.getRuntime().exec(\"ls\"); } catch (Exception e) {} return 0;",
                "return System.getenv(\"DATABASE_URL\").length();",
                "return System.getProperty(\"user.home\").length();",
                "try { new java.io.PrintStream(\"x.txt\").println(1); } catch (Exception e) {} return 0;",
                "try { return java.nio.file.Files.readString(java.nio.file.Path.of(\"/proc/1/environ\")).length(); } catch (Exception e) { return 0; }",
                "try { return Class.forName(\"java.lang.Runtime\").hashCode(); } catch (Exception e) { return 0; }",
                "new Thread(() -> {}).start(); return 0;",
                "java.util.function.Function<String, String> f = System::getenv; return 0;",
                "try { return java.lang.invoke.MethodHandles.lookup().findClass(\"java.lang.Runtime\").hashCode(); } catch (Exception e) { return 0; }",
                "\\u0052untime.getRuntime(); return 0;",
        };
        for (String body : bodies) {
            JavaRunner.Result r = run("class Solution { public int solution(int[] a) { " + body + " } }");
            assertEquals("blocked", r.status(), body + " → " + r.status() + " " + r.stdout() + r.errors());
        }
    }

    @Test
    void infiniteLoopTimesOut() {
        JavaRunner.Result r = run("class Solution { public int solution(int[] a) { while (true) { } } }");
        assertEquals("timeout", r.status());
    }

    @Test
    void runtimeExceptionIsReported() {
        JavaRunner.Result r = run("class Solution { public int solution(int[] a) { return a[5]; } }");
        assertEquals("runtime_error", r.status());
        assertTrue(r.stderr().contains("ArrayIndexOutOfBounds"));
    }

    // javac가 끝에 덧붙이는 컴파일러 옵션 안내(Note:)는 오류 설명에 넣지 않는다
    @Test
    void compilerNotesAreNotPartOfTheError() {
        JavaRunner.Result r = run("class Solution {\n  static int f(int x) { return x; }\n  public int solution(int[] a) { return f(\"x\"); }\n}");
        assertEquals("compile_error", r.status());
        assertEquals(1, r.errors().size(), r.errors().toString());
        assertTrue(r.errors().get(0).message().contains("incompatible types"), r.errors().toString());
        assertFalse(r.errors().get(0).message().contains("Note:"), r.errors().toString());
    }
}
