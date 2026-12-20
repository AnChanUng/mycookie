#!/usr/bin/env python3
"""홈서버 컨테이너의 메모리 상한(mem_limit) 합계가 예산 안에 있는지 확인한다(PR 검사에서 실행).

상한이 빠진 서비스가 있거나 합계가 예산을 넘으면 1로 끝난다. 예산의 근거는 docs/homeserver.md에 있다.
"""
import re
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
FILES = [HERE / "homeserver/docker-compose.yml", HERE / "monitoring/docker-compose.yml"]
BUDGET_MB = 5632  # WSL 6GB에서 리눅스와 Docker 몫 512MB를 뺀 값
UNITS = {"": 1 / 1024 ** 2, "b": 1 / 1024 ** 2, "k": 1 / 1024, "m": 1, "g": 1024}


def to_mb(value):
    match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*([bkmg]?)b?", str(value).strip().lower())
    return float(match[1]) * UNITS[match[2]] if match else None


def check(files, budget=BUDGET_MB):
    """(표에 쓸 줄, 문제 목록)을 돌려준다. YAML 앵커와 병합(<<)은 읽을 때 풀린다."""
    rows, problems, total = [], [], 0
    for path in files:
        for name, service in yaml.safe_load(path.read_text(encoding="utf-8"))["services"].items():
            limit = to_mb(service.get("mem_limit", ""))
            if not limit:
                problems.append(f"{path.parent.name}/{name}: mem_limit이 없거나 읽을 수 없습니다")
            rows.append((path.parent.name, name, limit or 0))
            total += limit or 0
    if total > budget:
        problems.append(f"상한 합계 {total:.0f}MB가 예산 {budget}MB를 넘습니다")
    rows.append(("합계", f"예산 {budget}MB", total))
    return rows, problems


if __name__ == "__main__":
    table, errors = check(FILES)
    print("| 묶음 | 서비스 | 상한(MB) |\n| --- | --- | ---: |")
    for group, service_name, mb in table:
        print(f"| {group} | {service_name} | {mb:.0f} |")
    for error in errors:
        print(f"::error::{error}")
    sys.exit(1 if errors else 0)
