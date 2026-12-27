import unittest

from pr_risk import approvers, classify, gate

MAIN = 'backend/src/main/java/com/csstudy/backend'


def level(path, status='modified', **extra):
    return classify([{'filename': path, 'status': status, **extra}])[0]


class ClassifyTest(unittest.TestCase):
    def test_levels(self):
        cases = {
            'low': ['README.md', 'docs/a.png', 'frontend/src/data/exam.ts', 'frontend/src/styles/v2.css',
                    'frontend/public/a.svg', 'backend/src/test/java/AuthTest.txt',
                    'backend/src/main/resources/duel-bank.json'],
            'medium': [f'{MAIN}/service/SearchService.java', 'frontend/src/App.tsx', 'frontend/vite.config.js',
                       'rag/run.py'],
            'high': [f'{MAIN}/security/Filter.java', f'{MAIN}/controller/AuthController.java',
                     f'{MAIN}/service/PaymentService.java', f'{MAIN}/service/RoleService.java',
                     f'{MAIN}/controller/AdminController.java', f'{MAIN}/controller/SecurityAdminController.java',
                     f'{MAIN}/controller/AccountAdminController.java',
                     f'{MAIN}/service/OwnerDocumentService.java', f'{MAIN}/entity/User.java',
                     f'{MAIN}/practice/SpringAttempt.java', f'{MAIN}/config/EnumCheckConstraintSync.java',
                     f'{MAIN}/chatbot/ArchitectureSubmissions.java',
                     f'{MAIN}/algorithm/AlgorithmStudyController.java', f'{MAIN}/algorithm/StudyEditors.java',
                     'backend/src/main/resources/application-prod.yml', 'backend/build.gradle.kts',
                     'deploy/homeserver/deploy.sh', 'frontend/nginx/default.conf', 'frontend/vercel.json',
                     '.github/workflows/ci.yml', '.github/scripts/pr_risk.py', 'frontend/package-lock.json'],
        }
        for expected, paths in cases.items():
            for path in paths:
                with self.subTest(path):
                    self.assertEqual(level(path), expected)

    def test_new_entity_is_medium(self):
        self.assertEqual(level(f'{MAIN}/entity/Fortune.java', 'added'), 'medium')
        self.assertEqual(level(f'{MAIN}/entity/Fortune.java', 'removed'), 'high')

    def test_package_json(self):
        path = 'frontend/package.json'
        self.assertEqual(level(path, patch='@@ -1 +1 @@\n   "a": "b",\n+    "check:x": "node scripts/x.mjs",'), 'medium')
        self.assertEqual(level(path, patch='@@ -1 +1 @@\n-    "react": "18.0.0",\n+    "react": "19.0.0",'), 'high')
        self.assertEqual(level(path), 'high')

    def test_highest_level_wins_and_rename_checks_old_path(self):
        files = [{'filename': 'frontend/src/App.tsx', 'status': 'modified'},
                 {'filename': 'deploy/a.sh', 'status': 'added'}, {'filename': 'a.md', 'status': 'added'}]
        found, reasons = classify(files)
        self.assertEqual((found, len(reasons)), ('high', 2))
        self.assertEqual(level(f'{MAIN}/util/Moved.java', 'renamed',
                               previous_filename=f'{MAIN}/security/Filter.java'), 'high')


class GateTest(unittest.TestCase):
    def ok(self, level, author='member', approved=(), base='dev', head='feature/a'):
        return gate(base, head, author, 'owner', level, list(approved))[0]

    def test_dev(self):
        self.assertTrue(self.ok('low'))
        for risk in ('medium', 'high'):
            self.assertTrue(self.ok(risk, 'owner'))
            self.assertFalse(self.ok(risk))
            self.assertTrue(self.ok(risk, approved=['owner']))
        self.assertFalse(self.ok('medium', approved=['other']))
        self.assertTrue(self.ok('high', approved=['other']))

    def test_master_accepts_only_dev(self):
        self.assertTrue(self.ok('high', base='master', head='dev'))
        self.assertFalse(self.ok('low', 'owner', ['other'], 'master', 'hotfix/a'))

    def test_last_review_counts(self):
        reviews = [{'login': login, 'state': state} for login, state in [
            ('author', 'APPROVED'), ('a', 'APPROVED'), ('a', 'COMMENTED'),
            ('b', 'APPROVED'), ('b', 'CHANGES_REQUESTED'), ('c', 'APPROVED'), ('c', 'DISMISSED')]]
        self.assertEqual(approvers(reviews, 'author'), ['a'])


if __name__ == '__main__':
    unittest.main()
