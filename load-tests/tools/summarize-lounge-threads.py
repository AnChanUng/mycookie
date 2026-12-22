"""라운지 SSE 전송 스레드 실험 결과(raw/*.json)를 표와 그래프로 정리한다.

    py load-tests/tools/summarize-lounge-threads.py

load-tests/results/lounge-threads/raw 아래 JSON 이름 규칙: A-t{스레드}-r{회차}, B-t{스레드}-r{회차}, C-t{스레드}-s{느린 접속자}-r{회차}, D-t{스레드}-stall
결과: summary.md(조건별 중앙값과 최소~최대), charts/*.png
"""
import json
import re
import statistics
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

HERE = Path(__file__).resolve().parents[1] / "results" / "lounge-threads"
RAW = HERE / "raw"
CHARTS = HERE / "charts"
CHARTS.mkdir(exist_ok=True)
plt.rcParams["font.family"] = "Malgun Gothic"
plt.rcParams["axes.unicode_minus"] = False

runs = {}
for path in sorted(RAW.glob("*.json")):
    runs[path.stem] = json.loads(path.read_text(encoding="utf-8"))


def get(r, path):
    v = r
    for key in path.split("."):
        if v is None:
            return None
        v = v.get(key)
    return v


METRICS = [
    ("연결 성공", "connected"),
    ("연결 거부", "refused"),
    ("보내기 성공률", "sendSuccessRate"),
    ("실제 전송(건/초)", "sendRatePerSec"),
    ("유실률(기존)", "lossRate"),
    ("제외된 쌍", "excludedByClose"),
    ("유실률(엄격)", "lossRateStrict"),
    ("p50(ms)", "latencyMs.p50"),
    ("p95(ms)", "latencyMs.p95"),
    ("p99(ms)", "latencyMs.p99"),
    ("일반 p95(ms)", "latencyMsNormalClients.p95"),
    ("느린 p95(ms)", "latencyMsSlowClients.p95"),
    ("실시간 전달(건/초)", "liveDeliveriesPerSec"),
    ("끊김", "disconnectedDuringRun"),
    ("재연결 시도", "reconnects.attempted"),
    ("재연결 성공", "reconnects.connected"),
    ("끊긴 동안 보낸 메시지", "reconnectRecovery.gapMessages"),
    ("다시 연결 뒤 되찾은 메시지", "reconnectRecovery.recovered"),
    ("CPU 평균(%)", "server.cpuPercentOfMachine.avg"),
    ("CPU 최대(%)", "server.cpuPercentOfMachine.max"),
    ("힙 평균(MB)", "server.heapUsedMB.avg"),
    ("힙 최대(MB)", "server.heapUsedMB.max"),
    ("RSS 최대(MB)", "server.rssMB.max"),
    ("JVM 스레드", "server.liveThreads.max"),
    ("전송 스레드", "server.deliveryThreads.total"),
    ("쓰기 중 평균", "server.deliveryThreads.avgWriting"),
    ("쓰기 중 최대", "server.deliveryThreads.maxWriting"),
    ("대기(idle) 평균", "server.deliveryThreads.avgIdle"),
    ("전송 스레드 CPU(ms)", "server.deliveryThreads.cpuMsDuringSend"),
    ("측정 도구 CPU(s)", "loadToolCpuSeconds"),
]


def group(prefix_re):
    out = {}
    for name, r in runs.items():
        m = re.match(prefix_re, name)
        if m:
            out.setdefault(m.group(1), []).append(r)
    return out


def fmt(v):
    if v is None:
        return "미측정"
    if isinstance(v, float):
        return f"{v:.4f}" if abs(v) < 1 else f"{v:,.1f}"
    return f"{v:,}"


def stat(values):
    values = [v for v in values if v is not None]
    if not values:
        return None, None, None
    return statistics.median(values), min(values), max(values)


def table(title, groups, order, key_label):
    lines = [f"## {title}", "", "중앙값, 괄호 안은 최소~최대(반복 측정). 반복이 1번이면 그 값만 적는다.", ""]
    keys = [k for k in order if k in groups]
    lines.append(f"| 지표 | " + " | ".join(f"{key_label}{k}" for k in keys) + " |")
    lines.append("| --- |" + " ---: |" * len(keys))
    for label, path in METRICS:
        cells = []
        for k in keys:
            med, lo, hi = stat([get(r, path) for r in groups[k]])
            if med is None:
                cells.append("미측정")
            elif len(groups[k]) == 1 or lo == hi:
                cells.append(fmt(med))
            else:
                cells.append(f"{fmt(med)} ({fmt(lo)}~{fmt(hi)})")
        lines.append(f"| {label} | " + " | ".join(cells) + " |")
    lines.append("")
    lines.append("반복 횟수: " + ", ".join(f"{key_label}{k} {len(groups[k])}회" for k in keys))
    lines.append("")
    return lines


THREADS = ["1", "2", "4", "8", "16"]
a = group(r"^A-t(\d+)-r\d+$")
b = group(r"^B-t(\d+)-r\d+$")
c = group(r"^C-t(\d+-s\d+)-r\d+$")
for t in ("1", "4", "16"):     # 느린 접속자 15명은 실험 A의 같은 스레드 결과를 쓴다
    if t in a:
        c[f"{t}-s15"] = a[t]
d = group(r"^(D-t\d+)-stall$")
e = group(r"^(E-t\d+)-reconnect$")

md = ["# 라운지 SSE 전송 스레드 실험 원본 요약", "", "`summarize-lounge-threads.py`가 `raw/*.json`에서 만든 표다.", ""]
md += table("실험 A: 접속 300명, 초당 약 10건, 60초, 느린 접속자 15명", a, THREADS, "스레드 ")
md += table("실험 B: 접속 200명, 보내는 사람 60명(초당 약 35건), 40초, 느린 접속자 15명", b, THREADS, "스레드 ")
md += table("실험 C: 느린 접속자 수(접속 300명, 초당 약 10건, 60초)", c,
            ["1-s0", "1-s15", "1-s50", "4-s0", "4-s15", "4-s50", "16-s15", "16-s50"], "스레드 ")
md += table("실험 D(추가): 전혀 읽지 않는 접속자 15명, 다시 연결 켬", d, ["D-t1", "D-t4", "D-t16"], "")
md += table("검증 E: 다시 연결 켬(접속 300명, 초당 약 10건, 60초, 느린 접속자 15명)", e, ["E-t1", "E-t4"], "")
(HERE / "summary.md").write_text("\n".join(md), encoding="utf-8")


def chart(groups, path, ylabel, title, filename, keys=THREADS, xlabel="전송 스레드 수"):
    keys = [k for k in keys if k in groups]
    if not keys:
        return
    # 값이 없는 조건(서버 지표를 재지 않은 회차 등)은 0으로 그리지 않고 빈 칸에 "미측정"이라고 적는다
    meds, los, his, measured = [], [], [], []
    for k in keys:
        med, lo, hi = stat([get(r, path) for r in groups[k]])
        measured.append(med is not None)
        meds.append(med if med is not None else 0)
        los.append(med - lo if med is not None else 0)
        his.append(hi - med if med is not None else 0)
    fig, ax = plt.subplots(figsize=(6.4, 3.8), dpi=120)
    if not any(measured):
        # 모두 미측정이면 예전 측정 그림이 남지 않게 "미측정" 안내 그림으로 덮어쓴다
        ax.text(0.5, 0.5, "미측정", ha="center", va="center", fontsize=16, color="gray", transform=ax.transAxes)
        ax.set_title(title, fontsize=11)
        ax.set_axis_off()
        fig.tight_layout()
        fig.savefig(CHARTS / filename)
        plt.close(fig)
        return
    ax.bar(keys, meds, yerr=[los, his], capsize=4, color=["#3b6ea5" if m else "none" for m in measured])
    for i, (v, m) in enumerate(zip(meds, measured)):
        label = (f"{v:,.0f}" if v >= 10 else f"{v:,.1f}") if m else "미측정"
        ax.annotate(label, (i, v), ha="center", va="bottom", fontsize=9, color="black" if m else "gray",
                    xytext=(0, 3), textcoords="offset points")
    ax.set_xlabel(xlabel)
    ax.set_ylabel(ylabel)
    ax.set_title(title, fontsize=11)
    ax.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    fig.savefig(CHARTS / filename)
    plt.close(fig)


chart(a, "latencyMs.p95", "ms", "실험 A 전달 지연 p95 (중앙값, 막대 끝 선은 최소~최대)", "a-p95.png")
chart(b, "latencyMs.p95", "ms", "실험 B(폭증) 전달 지연 p95", "b-p95.png")
chart(a, "server.cpuPercentOfMachine.avg", "% (PC 전체 8코어 기준)", "실험 A 서버 CPU 평균", "a-cpu.png")
chart(b, "server.cpuPercentOfMachine.avg", "% (PC 전체 8코어 기준)", "실험 B 서버 CPU 평균", "b-cpu.png")
chart(a, "server.heapUsedMB.max", "MB", "실험 A 힙 사용 최대", "a-heap.png")
chart(a, "server.rssMB.max", "MB", "실험 A 프로세스 RSS 최대", "a-rss.png")
chart(c, "latencyMsNormalClients.p95", "ms", "실험 C 일반 접속자 전달 지연 p95",
      "c-normal-p95.png", keys=["1-s0", "1-s15", "1-s50", "4-s0", "4-s15", "4-s50", "16-s15", "16-s50"], xlabel="스레드-느린 접속자 수")
chart(d, "latencyMsNormalClients.p95", "ms", "실험 D 멈춘 접속자 15명일 때 일반 접속자 p95",
      "d-normal-p95.png", keys=["D-t1", "D-t4", "D-t16"], xlabel="조건")
print("\n".join(md))
