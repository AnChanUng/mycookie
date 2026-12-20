import tempfile
import unittest
from pathlib import Path

from check_memory_limits import FILES, check, to_mb

BASE = """
x-app: &app
  mem_limit: 1g
services:
  one: {<<: *app}
  two:
    <<: *app
    mem_limit: 512m
"""


class MemoryLimitTest(unittest.TestCase):
    def problems(self, text, budget=1536):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, "docker-compose.yml")
            path.write_text(text, encoding="utf-8")
            rows, problems = check([path], budget)
            return rows[-1][2], problems

    def test_anchor_and_override(self):
        self.assertEqual(self.problems(BASE), (1536, []))

    def test_over_budget(self):
        self.assertEqual(len(self.problems(BASE, 1535)[1]), 1)

    def test_missing_or_unreadable_limit(self):
        self.assertIn("three", self.problems(BASE + "  three: {image: x}\n")[1][0])
        self.assertIn("three", self.problems(BASE + "  three: {mem_limit: many}\n")[1][0])

    def test_units(self):
        self.assertEqual([to_mb(v) for v in ("1g", "64m", "2048k", "512MB", 1048576)], [1024, 64, 2, 512, 1])

    def test_current_files_pass(self):
        self.assertEqual(check(FILES)[1], [])


if __name__ == "__main__":
    unittest.main()
