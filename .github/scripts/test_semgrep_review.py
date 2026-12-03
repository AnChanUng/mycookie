import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from semgrep_review import report, main


class ReviewTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.summary = Path(self.temp.name) / 'summary.md'
        self.env = patch.dict(os.environ, {'GITHUB_STEP_SUMMARY': str(self.summary), 'REVIEW_BASE_SHA': ''})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.lines = []
        self.finding = {'path': 'sample.js', 'start': {'line': 3}, 'check_id': 'sample-rule',
                        'extra': {'lines': 'PRIVATE SOURCE', 'message': 'PRIVATE MESSAGE'}}

    def run_report(self, results, status=0, blocking=True, errors=None):
        return report({'results': results, 'errors': errors or []}, status, blocking, self.lines.append)

    def test_clean(self):
        self.assertEqual(self.run_report([]), 0)

    def test_new_findings_block_without_exposing_source(self):
        self.assertEqual(self.run_report([self.finding], 1), 1)
        self.assertIn('::error file=sample.js,line=3', self.lines[0])
        self.assertNotIn('PRIVATE', ''.join(self.lines) + self.summary.read_text(encoding='utf-8'))

    def test_existing_findings_are_advisory(self):
        self.assertEqual(self.run_report([self.finding], 1, False), 0)
        self.assertTrue(self.lines[0].startswith('::warning'))

    def test_scan_failures_never_pass(self):
        for status in (2, 7):
            self.assertEqual(self.run_report([], status, False), 2)
        self.assertEqual(self.run_report([], errors=[{'type': 'ParseError'}]), 2)
        self.assertEqual(self.run_report([], 1), 2)

    def test_annotation_command_escaping(self):
        self.finding['path'] = 'sample,part.js\n::error::injected'
        self.run_report([self.finding], 1)
        self.assertIn('%2C', self.lines[0])
        self.assertIn('%0A', self.lines[0])
        self.assertNotIn('\n', self.lines[0])

    def test_partial_analysis_warning_is_advisory_only_on_full_scan(self):
        warning = [{'level': 'warn', 'type': 'PartialParsing'}]
        self.assertEqual(self.run_report([], 0, False, warning), 0)
        self.assertTrue(any(line.startswith('::warning') for line in self.lines))
        self.assertEqual(self.run_report([], 0, True, warning), 2)

    def test_scan_errors_show_kind_and_place_without_message(self):
        error = {'level': 'warn', 'type': ['PartialParsing', []], 'message': 'PRIVATE SOURCE',
                 'spans': [{'file': 'a.yml', 'start': {'line': 7}}]}
        self.assertEqual(self.run_report([], 0, True, [error]), 2)
        joined = ''.join(self.lines)
        self.assertIn('PartialParsing warn a.yml 7', joined)
        self.assertNotIn('PRIVATE', joined)

    def test_invalid_baseline_rejected(self):
        with patch.dict(os.environ, {'REVIEW_BASE_SHA': '--option'}):
            with self.assertRaises(ValueError):
                main()


if __name__ == '__main__':
    unittest.main()
