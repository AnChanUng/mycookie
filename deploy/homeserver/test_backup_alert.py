"""백업, 복원, 배포 스크립트의 실패 처리와 알림(healthcheck.py) 테스트. docker, git, gpg, rclone은 가짜로 바꾼다."""
import os
import shutil
import subprocess
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import healthcheck

HERE = Path(__file__).resolve().parent
BASH = os.environ.get("TEST_BASH") or shutil.which("bash")
OLD = time.time() - 20 * 86400
STUBS = {
    "docker": 'db="${!#}"; [ "$db" = "$FAIL_DUMP" ] && { echo partial; exit 1; }; head -c 20000 /dev/zero',
    "gpg": 'while [ $# -gt 1 ]; do [ "$1" = -o ] && out="$2"; shift; done; cp "$1" "$out"',
    "rclone": 'echo "$*" >> "$RCLONE_LOG"; [ "$1" = copy ] && [ -n "$FAIL_UPLOAD" ] && exit 1; exit 0',
}


class BackupScriptTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.backups, self.copies = self.root / "backups", self.root / "copies"
        for path in (self.backups, self.copies, self.root / "bin"):
            path.mkdir()
        for name, body in STUBS.items():
            stub = self.root / "bin" / name
            stub.write_text(f"#!/usr/bin/env bash\n{body}\n", newline="\n")
            stub.chmod(0o755)
        (self.root / ".env").write_text(
            f"RCLONE_REMOTE=mock:backups\nBACKUP_COPY_DIR={self.copies.as_posix()}\n", newline="\n")
        (self.root / ".backup-passphrase").write_text("mock")
        self.log = self.root / "rclone.log"

    def old(self, path):
        path.write_text("old")
        os.utime(path, (OLD, OLD))
        return path

    def backup(self, **env):
        # PATH는 bash 안에서 앞에 붙인다(Windows의 Git Bash에서도 같은 방식으로 돈다)
        command = 'export PATH="$(cd "$DEVCOOKIE_ROOT/bin" && pwd):$PATH"; exec bash "$SCRIPT"'
        return subprocess.run(
            [BASH, "-c", command], capture_output=True, timeout=60,
            env={**os.environ, "DEVCOOKIE_ROOT": self.root.as_posix(), "SCRIPT": (HERE / "backup.sh").as_posix(),
                 "RCLONE_LOG": self.log.as_posix(), "FAIL_DUMP": "", "FAIL_UPLOAD": "", **env}).returncode

    def names(self, folder):
        return sorted(p.name.split("-")[0] for p in folder.iterdir())

    def status(self):
        return (self.root / ".backup-status").read_text().split()

    def test_success_cleans_old_files(self):
        old = [self.old(self.backups / n) for n in ("cookie_prod-1.dump", "neon-1.dump", "cookie_prod-1.dump.part")]
        old.append(self.old(self.copies / "cookie_prod-1.dump"))
        self.assertEqual(self.backup(), 0)
        self.assertEqual(self.status(), [])
        self.assertEqual(self.names(self.backups), ["cookie_prod", "cookie_staging"])
        self.assertEqual(self.names(self.copies), ["cookie_prod", "cookie_staging"])
        self.assertFalse(any(p.exists() for p in old))

    def test_failed_dump_keeps_going_and_keeps_old_backup(self):
        old = [self.old(self.backups / "cookie_prod-1.dump"), self.old(self.copies / "cookie_prod-1.dump")]
        self.assertEqual(self.backup(FAIL_DUMP="cookie_prod"), 1)
        self.assertEqual(self.status(), ["cookie_prod:dump"])
        self.assertTrue(all(p.exists() for p in old))
        self.assertEqual(self.names(self.backups), ["cookie_prod", "cookie_staging"])
        self.assertEqual(list(self.backups.glob("*.part")), [])
        self.assertNotIn("cookie_prod-", self.log.read_text())  # 클라우드의 예전 백업도 지우지 않는다

    def test_failed_upload_and_copy_are_reported(self):
        self.copies.rmdir()
        self.assertEqual(self.backup(FAIL_UPLOAD="1"), 1)
        self.assertEqual(self.status(), ["cookie_prod:upload", "cookie_prod:copy",
                                         "cookie_staging:upload", "cookie_staging:copy"])
        self.assertEqual(len(list(self.backups.glob("*.dump"))), 2)
        self.assertEqual(list(self.backups.glob("*.gpg")), [])
        self.assertNotIn("delete", self.log.read_text())


class ScriptTest(unittest.TestCase):
    """docker, git을 가짜로 바꿔 스크립트를 돌리고, 부른 명령을 calls로 본다."""

    def prepare(self, stubs, env_file=""):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "bin").mkdir()
        (self.root / ".env").write_text(env_file, newline="\n")
        self.log = self.root / "calls.log"
        for name, body in stubs.items():
            stub = self.root / "bin" / name
            stub.write_text(f'#!/usr/bin/env bash\necho "{name} $*" >> "$CALLS"\n{body}\n', newline="\n")
            stub.chmod(0o755)

    def script(self, name, *args, cwd=None, **env):
        self.log.write_text("")
        command = 'export PATH="$(cd "$DEVCOOKIE_ROOT/bin" && pwd):$PATH"; exec bash "$SCRIPT" "$@"'
        return subprocess.run(
            [BASH, "-c", command, "bash", *args], capture_output=True, timeout=60, cwd=cwd,
            env={**os.environ, "DEVCOOKIE_ROOT": self.root.as_posix(), "SCRIPT": (HERE / name).as_posix(),
                 "CALLS": self.log.as_posix(), **env}).returncode

    def calls(self):
        return self.log.read_text()


class RestoreScriptTest(ScriptTest):
    def setUp(self):
        self.prepare({"docker": """case "$*" in
  *"pg_restore --list"*) grep -q '^DUMP' || exit 1; [ -z "$VECTOR_DUMP" ] || echo '2; 3079 1 EXTENSION - vector ' ;;
  *"pg_restore -f /dev/null"*) grep -q 'END$' ;;
  *pg_available_extensions*) echo "$VECTOR_IMAGE" ;;
  *" psql "*) cat >> "$CALLS" ;;
  *"pg_restore -U"*) echo "restored: $(cat)" >> "$CALLS" ;;
esac"""})
        self.dumps = self.root / "dumps"
        self.dumps.mkdir()

    def restore(self, name, **env):
        return self.script("restore.sh", name, "cookie_prod", "--yes", cwd=self.dumps,
                           **{"VECTOR_DUMP": "", "VECTOR_IMAGE": "", **env})

    def test_relative_path_is_restored(self):
        (self.dumps / "good.dump").write_text("DUMP data END")
        self.assertEqual(self.restore("good.dump"), 0)
        steps = [self.calls().index(s) for s in (
            "pg_restore --list", "stop backend-prod", "DROP DATABASE", "CREATE EXTENSION vector",
            "restored: DUMP data END", "start backend-prod")]
        self.assertEqual(steps, sorted(steps))

    def test_bad_dump_leaves_database_alone(self):
        (self.dumps / "empty.dump").write_text("")
        (self.dumps / "broken.dump").write_text("html END")
        (self.dumps / "cut.dump").write_text("DUMP da")
        for name in ("missing.dump", "empty.dump", "broken.dump", "cut.dump"):
            with self.subTest(name):
                self.assertNotEqual(self.restore(name), 0)
                self.assertNotIn("stop", self.calls())
                self.assertNotIn("DROP", self.calls())

    def test_vector_dump_needs_vector_image(self):
        (self.dumps / "good.dump").write_text("DUMP data END")
        self.assertNotEqual(self.restore("good.dump", VECTOR_DUMP="1"), 0)
        self.assertNotIn("stop", self.calls())
        self.assertEqual(self.restore("good.dump", VECTOR_DUMP="1", VECTOR_IMAGE="1"), 0)


@unittest.skipUnless(shutil.which("flock"), "flock이 있는 리눅스에서만")
class DeployScriptTest(ScriptTest):
    def setUp(self):
        self.prepare({
            "docker": '[ -n "$FAIL" ] && [[ "$*" == "build "*"$FAIL"* ]] && exit 1; exit 0',
            "git": 'case "$*" in *"rev-parse HEAD") echo old ;; *rev-parse*) echo new ;; *diff*) echo backend/a ;; esac',
        }, "MIN_BUILD_MEM_MB=0\nTUNNEL_TOKEN=mock\n")
        for name in ("app", "staging"):
            (self.root / name / ".git").mkdir(parents=True)

    def deploy(self, fail=""):
        return self.script("deploy.sh", FAIL=fail)

    def status(self):
        return (self.root / ".deploy-status").read_text().split()

    def done(self, tag):
        return (self.root / f".deployed-{tag}").read_text().strip()

    def test_failed_production_build_does_not_block_staging(self):
        self.assertEqual(self.deploy(fail="backend:prod"), 1)
        self.assertEqual(self.status(), ["prod"])
        self.assertNotIn("backend-prod", self.calls())  # 실패한 뒤 단계로 넘어가지 않는다
        self.assertIn("up -d --no-deps backend-staging", self.calls())
        self.assertIn("up -d --no-deps cloudflared", self.calls())
        self.assertEqual((self.done("prod"), self.done("staging")), ("old", "new"))
        self.assertEqual(self.deploy(), 0)
        self.assertEqual(self.status(), [])
        self.assertEqual(self.done("prod"), "new")

    def test_postponed_build_keeps_failure(self):
        self.deploy(fail="backend:prod")
        (self.root / ".deployed-staging").unlink()
        (self.root / ".env").write_text("MIN_BUILD_MEM_MB=999999999\n", newline="\n")
        self.assertEqual(self.deploy(), 1)
        self.assertEqual(self.status(), ["prod"])

    def test_early_stop_is_reported(self):
        (self.root / "backups").write_text("")  # mkdir이 실패한다
        self.assertNotEqual(self.deploy(), 0)
        self.assertEqual(self.status(), ["other"])


class DeployAlertTest(unittest.TestCase):
    def test_alerts_once_and_on_recovery(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        status, state = Path(folder.name) / "status", Path(folder.name) / "alerted"
        with patch.object(healthcheck, "DEPLOY_STATUS", status), patch.object(healthcheck, "DEPLOY_STATE", state), \
                patch.object(healthcheck, "post") as post:
            healthcheck.check_deploy("mock")
            post.assert_not_called()
            for content, count, expected in (("prod\n", 1, "운영을 새 버전으로"), ("", 2, "다시 정상")):
                status.write_text(content)
                healthcheck.check_deploy("mock")
                healthcheck.check_deploy("mock")
                self.assertEqual(post.call_count, count)
                self.assertIn(expected, post.call_args.args[1]["text"])


class BackupAlertTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        self.status, self.state = root / "status", root / "alerted"
        self.files = [root / f"{db}-1.dump" for db in healthcheck.BACKUP_DBS]
        for path in self.files:
            path.write_bytes(b"0" * 20000)
        for name, value in (("BACKUP_DIR", root), ("BACKUP_STATUS", self.status), ("BACKUP_STATE", self.state)):
            self.mock(patch.object(healthcheck, name, value))
        self.run_command = self.mock(patch.object(healthcheck, "run", return_value="inactive\n"))
        self.post = self.mock(patch.object(healthcheck, "post"))

    def mock(self, patcher):
        self.addCleanup(patcher.stop)
        return patcher.start()

    def text(self):
        return self.post.call_args.args[1]["text"]

    def test_alerts_once_and_on_recovery(self):
        healthcheck.check_backup("mock")
        self.post.assert_not_called()
        self.status.write_text("cookie_prod:upload\n")
        healthcheck.check_backup("mock")
        healthcheck.check_backup("mock")
        self.post.assert_called_once()
        self.assertIn("cookie_prod: 클라우드에 올리지 못함", self.text())
        self.status.write_text("")
        healthcheck.check_backup("mock")
        healthcheck.check_backup("mock")
        self.assertEqual(self.post.call_count, 2)
        self.assertIn("다시 정상", self.text())

    def test_stale_missing_and_small(self):
        old = time.time() - 27 * 3600
        os.utime(self.files[0], (old, old))
        self.files[1].write_bytes(b"0")
        healthcheck.check_backup("mock")
        self.assertIn("cookie_prod: 26시간", self.text())
        self.assertIn("cookie_staging: 최근 백업 파일이 너무 작음", self.text())
        self.files[1].unlink()
        healthcheck.check_backup("mock")
        self.assertIn("cookie_staging: 26시간", self.text())

    def test_waits_while_backup_is_running(self):
        self.status.write_text("cookie_prod:dump")
        self.run_command.return_value = "activating\n"
        healthcheck.check_backup("mock")
        self.post.assert_not_called()

    def test_failed_delivery_is_retried(self):
        self.status.write_text("cookie_prod:dump")
        self.post.side_effect = [TimeoutError(), None]
        with self.assertRaises(TimeoutError):
            healthcheck.check_backup("mock")
        self.assertFalse(self.state.exists())
        healthcheck.check_backup("mock")
        self.assertTrue(self.state.exists())


if __name__ == "__main__":
    unittest.main()
