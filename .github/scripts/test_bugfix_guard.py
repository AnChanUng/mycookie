import tempfile
import unittest
from pathlib import Path

from bugfix_guard import check_results, parse, problems, read_results, test_classes as changed_classes

CODE = 'backend/src/main/java/com/csstudy/backend/service/SearchService.java'
TEST = 'backend/src/test/java/com/csstudy/backend/service/SearchServiceBugTest.java'


def patch(path, added=('int a = 1;',), removed=(), head=''):
    body = ''.join(f'-{line}\n' for line in removed) + ''.join(f'+{line}\n' for line in added)
    return f'diff --git a/{path} b/{path}\n{head}index 1..2\n--- a/{path}\n+++ b/{path}\n@@ -1 +1 @@\n{body}'


NEW = 'new file mode 100644\n'
FIX = patch(CODE, removed=('int a = 0;',))
REPRO = patch(TEST, head=NEW)


class DiffTest(unittest.TestCase):
    def reject(self, text, expected):
        self.assertIn(expected, '\n'.join(problems(parse(text))))

    def test_small_fix_with_test_passes(self):
        files = parse(FIX + REPRO)
        self.assertEqual([], problems(files))
        self.assertEqual(['com.csstudy.backend.service.SearchServiceBugTest'], changed_classes(files))

    def test_needs_fix_and_test(self):
        self.reject(FIX, '재현하는 테스트가 없어요')
        self.reject(REPRO, '고친 코드가 없어요')

    def test_only_backend_java(self):
        for path in ['.github/workflows/ci.yml', 'deploy/homeserver/deploy.sh', 'backend/build.gradle.kts', '.gitignore',
                     'backend/src/main/resources/application.yml', 'frontend/src/App.tsx', 'CLAUDE.md',
                     'backend/src/main/java/../../../../deploy/A.java']:
            self.reject(FIX + REPRO + patch(path), '백엔드 Java 코드와 테스트만')

    def test_high_risk_code_needs_a_person(self):
        base = 'backend/src/main/java/com/csstudy/backend'
        for path in ['security/Filter.java', 'service/PaymentService.java', 'entity/User.java', 'service/RoleService.java',
                     'controller/AdminController.java', 'controller/SecurityAdminController.java']:
            self.reject(patch(f'{base}/{path}') + REPRO, '사람이 직접 고쳐야')

    def test_permission_checks_cannot_be_removed(self):
        for line in ['adminAuth.require(key);', 'User user = auth.requireUser(request);', 'adminAuth.requireKey(key);',
                     'roles.require(request, Role.OWNER);', 'if (adminAuth.isAdmin(request)) return;',
                     'if (!roles.has(user, Role.TEAM)) return;', 'if (!access.allows(user)) return;',
                     'if (!removable(review, userId)) throw new CookieException(CookieErrorCode.FORBIDDEN);']:
            self.reject(patch(CODE, removed=[line]) + REPRO, '권한 확인을 지우거나')
        for line in ['Objects.requireNonNull(a);', 'contract.required("a");']:
            self.assertEqual([], problems(parse(patch(CODE, removed=[line]) + REPRO)))

    def test_no_new_features(self):
        self.reject(patch(CODE, head=NEW) + REPRO, '새 클래스는 기능 추가')
        self.reject(patch(CODE, ['@GetMapping("/x")']) + REPRO, '새 API 주소')
        self.reject(patch(CODE, ['new ProcessBuilder("sh")']) + REPRO, '외부 명령')

    def test_existing_tests_cannot_be_weakened(self):
        self.reject(FIX + patch(TEST, removed=['assertThat(a).isOne();']), '기존 테스트를 고치거나')
        self.reject(FIX + patch(TEST, ['@Disabled'], head=NEW), '건너뛰는 테스트')
        self.assertEqual([], problems(parse(FIX + patch(TEST))))

    def test_size_delete_mode_binary(self):
        self.reject(patch(CODE, ['x'] * 151) + REPRO, '코드 변경이 커요')
        self.reject(FIX + patch(TEST, ['x'] * 301, head=NEW), '테스트 변경이 커요')
        self.reject(patch(CODE, (), ['x'], 'deleted file mode 100644\n') + REPRO, '지울 수 없어요')
        self.reject(FIX + patch(TEST, head='new file mode 120000\n'), '형식이나 권한')
        self.reject(patch(CODE, head='old mode 100644\nnew mode 100755\n') + REPRO, '형식이나 권한')

    def test_lines_that_look_like_headers_stay_in_the_file(self):
        files = parse(patch(CODE, ['++ b/deploy/x', 'new file mode 120000']) + REPRO)
        self.assertEqual(2, len(files))
        self.assertEqual('modified', files[0]['status'])

    def test_strange_patch_stops(self):
        for text in ['hello\n' + FIX, FIX.replace(f'b/{CODE}\n', 'b/deploy/x\n', 1), 'diff --git "a/\\x" "b/\\x"\n']:
            with self.assertRaises(ValueError):
                parse(text)


class ResultsTest(unittest.TestCase):
    def test_reads_only_changed_classes(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'TEST-a.xml').write_text(
                '<testsuite><testcase classname="a.B" name="x()"><failure/></testcase>'
                '<testcase classname="a.B" name="y()"/><testcase classname="a.B" name="z()"><skipped/></testcase>'
                '<testcase classname="a.Other" name="x()"><failure/></testcase></testsuite>')
            self.assertEqual(({'a.B.y()'}, {'a.B.x()'}), read_results(folder, ['a.B']))

    def test_red_then_green(self):
        self.assertIsNone(check_results('red', set(), {'t'}, []))
        self.assertIn('재현하지 못했어요', check_results('red', {'t'}, set(), []))
        self.assertIsNone(check_results('green', {'t', 'u'}, set(), ['t']))
        self.assertIn('실패하는', check_results('green', set(), {'t'}, ['t']))
        self.assertIn('실행되지 않았어요', check_results('green', {'u'}, set(), ['t']))


if __name__ == '__main__':
    unittest.main()
