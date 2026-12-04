#!/usr/bin/env python3
"""나의쿠키 핵심 ERD(core-erd.svg)를 만든다.

컬럼은 backend/.../entity의 JPA 엔티티와 search, chatbot 패키지의 DDL을 기준으로 적는다.
  python3 docs/architecture/erd.py
PNG는 render.mjs로 만든다(node docs/architecture/render.mjs <Pretendard woff2 폴더> core-erd).
"""
from pathlib import Path

OUT = Path(__file__).with_name("core-erd.svg")
W, H = 1520, 1360
TW = 300          # 표 너비
HEAD, ROW = 42, 28

# 영역별 머리 색
MEMBER, STUDY, BANK, INDEX = "4F46E5", "7C3AED", "0D9488", "059669"
KEY = {"PK": ("FEF3C7", "B45309"), "FK": ("DBEAFE", "1D4ED8"), "UQ": ("EDE9FE", "6D28D9")}

parts = []
add = parts.append


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def text(x, y, s, size=14, weight=500, color="1E293B", anchor="start", mono=False):
    fam = ' font-family="JetBrains Mono, Consolas, Menlo, monospace"' if mono else ""
    add(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="#{color}" text-anchor="{anchor}"{fam}>{esc(s)}</text>')


tables = {}


def table(name, x, y, color, cols, note=None, w=TW):
    """cols: (키 표시, 컬럼, 타입). 키 표시는 'PK', 'FK', 'UQ', 'FK?'(빈 값 허용) 또는 ''"""
    h = HEAD + len(cols) * ROW + (30 if note else 10)
    tables[name] = (x, y, w, h)
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="#fff" stroke="#E2E8F0" stroke-width="1.5" filter="url(#sh)"/>')
    add(f'<path d="M{x} {y+HEAD}V{y+12}a12 12 0 0 1 12-12H{x+w-12}a12 12 0 0 1 12 12V{y+HEAD}Z" fill="#{color}"/>')
    text(x + 16, y + 27, name, 16, 700, "FFFFFF", mono=True)
    for i, (key, col, typ) in enumerate(cols):
        ry = y + HEAD + i * ROW
        if i % 2:
            add(f'<rect x="{x+1}" y="{ry}" width="{w-2}" height="{ROW}" fill="#F8FAFC"/>')
        if key:
            k = key.rstrip("?")
            bg, fg = KEY[k]
            add(f'<rect x="{x+12}" y="{ry+6}" width="30" height="16" rx="4" fill="#{bg}"/>')
            text(x + 27, ry + 18, k, 10, 800, fg, "middle")
        weight = 700 if key.startswith("PK") else 500
        text(x + 52, ry + 19, col + ("?" if key.endswith("?") else ""), 13, weight, "1E293B", mono=True)
        text(x + w - 14, ry + 19, typ, 12, 500, "94A3B8", "end", mono=True)
    if note:
        text(x + 14, y + h - 11, note, 12, 500, "64748B")


def row_y(name, i):
    x, y, w, h = tables[name]
    return y + HEAD + i * ROW + ROW / 2


def edge(name, side):
    x, y, w, h = tables[name]
    return x if side == "L" else x + w


def mark(x, y, d, kind, color):
    """(x, y)는 표 가장자리. d는 표 쪽을 향하는 단위 방향(dx, dy). kind: one, zero_one, many, zero_many"""
    dx, dy = d
    px, py = -dy, dx   # 수직 방향
    s = f'stroke="#{color}" stroke-width="1.8" fill="none" stroke-linecap="round"'
    def at(t, o=0):
        return x - dx * t + px * o, y - dy * t + py * o
    if kind in ("many", "zero_many"):
        a, b, c = at(14), at(0, 8), at(0, -8)
        add(f'<path d="M{a[0]} {a[1]}L{b[0]} {b[1]}M{a[0]} {a[1]}L{c[0]} {c[1]}" {s}/>')
        bar = 20
    else:
        p, q = at(9, 7), at(9, -7)
        add(f'<path d="M{p[0]} {p[1]}L{q[0]} {q[1]}" {s}/>')
        bar = 16
    if kind == "one":
        p, q = at(15, 7), at(15, -7)
        add(f'<path d="M{p[0]} {p[1]}L{q[0]} {q[1]}" {s}/>')
    if kind.startswith("zero"):
        cx, cy = at(bar + 5)
        add(f'<circle cx="{cx}" cy="{cy}" r="5" fill="#fff" stroke="#{color}" stroke-width="1.8"/>')


def link(points, start, end, color="64748B", dash=False):
    d = ' stroke-dasharray="6 5"' if dash else ""
    p = " ".join(f"{a},{b}" for a, b in points)
    add(f'<polyline points="{p}" fill="none" stroke="#{color}" stroke-width="1.8"{d}/>')
    def toward(a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        n = max(abs(dx), abs(dy)) or 1
        return dx / n, dy / n
    # 첫 점은 앞쪽 표, 끝 점은 뒤쪽 표 가장자리
    mark(*points[0], toward(points[1], points[0]), start, color)
    mark(*points[-1], toward(points[-2], points[-1]), end, color)


def section(x, y, w, h, title, sub, color):
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="18" fill="#{color}" fill-opacity=".045" stroke="#{color}" stroke-opacity=".35" stroke-width="1.5"/>')
    text(x + 24, y + 34, title, 19, 800, color)
    text(x + 24, y + 58, sub, 13, 500, "64748B")


# ── 제목 ───────────────────────────────────────────
text(40, 58, "나의쿠키 핵심 ERD", 32, 800, "0F172A")
text(42, 88, "회원과 학습 기록은 JPA 관계로 묶고, 검색과 RAG 색인은 각자의 키로 따로 관리합니다", 15, 500, "475569")
lx = 1180
for k, label in [("PK", "기본 키"), ("FK", "외래 키"), ("UQ", "유일")]:
    bg, fg = KEY[k]
    add(f'<rect x="{lx}" y="68" width="30" height="16" rx="4" fill="#{bg}"/>')
    text(lx + 15, 80, k, 10, 800, fg, "middle")
    text(lx + 38, 81, label, 13, 600, "475569")
    lx += 38 + len(label) * 14 + 26

# ── 회원과 학습 기록 ─────────────────────────────────
section(20, 116, W - 40, 850, "회원과 학습 기록", "JPA 엔티티(@Table, @JoinColumn, 유일 제약) 기준. 컬럼 이름 뒤 ?는 빈 값 허용", MEMBER)

table("social_accounts", 50, 200, MEMBER, [
    ("PK", "id", "bigint"), ("FK", "user_id", "bigint"), ("", "provider", "varchar(16)"),
    ("", "provider_user_id", "varchar(128)"), ("", "email", "varchar(255)"), ("", "created_at", "timestamp"),
], "UQ (provider, provider_user_id), (user_id, provider)")
table("exam_progress", 50, 475, STUDY, [
    ("PK", "id", "bigint"), ("FK", "user_id", "bigint"), ("", "company", "varchar(32)"),
    ("", "data", "text"), ("", "solved_count", "int"), ("", "updated_at", "timestamp"),
], "UQ (user_id, company)")
table("user_profiles", 50, 750, MEMBER, [
    ("PK", "id", "bigint"), ("UQ", "user_id", "bigint"), ("", "avatar", "varchar(16)"),
    ("", "bio", "varchar(60)"), ("", "theme", "varchar(16)"),
])

table("users", 440, 330, MEMBER, [
    ("PK", "id", "bigint"), ("UQ", "nickname", "varchar(255)"), ("UQ?", "email", "varchar(254)"),
    ("", "password", "varchar(255)"), ("", "base_tier", "varchar(16)"), ("", "created_at", "timestamp"),
])

table("user_question_progress", 830, 200, STUDY, [
    ("PK", "id", "bigint"), ("FK", "user_id", "bigint"), ("FK", "question_id", "bigint"),
    ("", "study_count", "int"), ("", "bookmarked", "boolean"), ("", "last_studied_at", "timestamp"),
], "UQ (user_id, question_id)")
table("answers", 830, 560, STUDY, [
    ("PK", "id", "bigint"), ("FK?", "user_id", "bigint"), ("FK?", "question_id", "bigint"),
    ("", "user_answer", "text"), ("", "score", "int"), ("", "feedback", "text"), ("", "created_at", "timestamp"),
])

table("questions", 1190, 330, BANK, [
    ("PK", "id", "bigint"), ("FK?", "category_id", "bigint"), ("", "title", "varchar(255)"),
    ("", "content", "text"), ("", "difficulty", "varchar"), ("", "created_at", "timestamp"),
])
table("categories", 1190, 690, BANK, [
    ("PK", "id", "bigint"), ("", "name", "varchar(255)"), ("UQ", "slug", "varchar(255)"), ("", "display_order", "int"),
])

uL, uR = edge("users", "L"), edge("users", "R")
uid = row_y("users", 0)
# users → 왼쪽(회원 계정, 시험 진도, 프로필)
c1 = edge("social_accounts", "R")
link([(uL, uid), (400, uid), (400, row_y("social_accounts", 1)), (c1, row_y("social_accounts", 1))], "one", "zero_many")
link([(uL, row_y("users", 2)), (385, row_y("users", 2)), (385, row_y("exam_progress", 1)), (c1, row_y("exam_progress", 1))], "one", "zero_many")
link([(uL, row_y("users", 4)), (410, row_y("users", 4)), (410, row_y("user_profiles", 1)), (c1, row_y("user_profiles", 1))], "one", "zero_one", dash=True)
# users → 오른쪽(문제별 진도, 답안)
c3 = edge("user_question_progress", "L")
link([(uR, uid), (775, uid), (775, row_y("user_question_progress", 1)), (c3, row_y("user_question_progress", 1))], "one", "zero_many")
link([(uR, row_y("users", 4)), (790, row_y("users", 4)), (790, row_y("answers", 1)), (c3, row_y("answers", 1))], "zero_one", "zero_many")
# questions → 문제별 진도, 답안, 분류
qL = edge("questions", "L")
c3r = edge("user_question_progress", "R")
link([(qL, row_y("questions", 0)), (1160, row_y("questions", 0)), (1160, row_y("user_question_progress", 2)), (c3r, row_y("user_question_progress", 2))], "one", "zero_many")
link([(qL, row_y("questions", 3)), (1160, row_y("questions", 3)), (1160, row_y("answers", 2)), (c3r, row_y("answers", 2))], "zero_one", "zero_many")
qx, qy, qw, qh = tables["questions"]
cx, cy, cw, ch = tables["categories"]
link([(qx + qw / 2, cy), (qx + qw / 2, qy + qh)], "zero_one", "zero_many")

# 관계 범례
ly = 925
items = [("one", "zero_many", False, "1 : 0..N"), ("zero_one", "zero_many", False, "0..1 : 0..N (빈 값 허용 FK)"),
         ("one", "zero_one", True, "논리 관계(FK 제약 없이 유일 컬럼으로 연결)")]
x0 = 440
for a, b, dash, label in items:
    link([(x0, ly), (x0 + 90, ly)], a, b, dash=dash)
    text(x0 + 104, ly + 5, label, 13, 500, "475569")
    x0 += 104 + len(label) * 11 + 40

# ── 검색과 RAG 색인 ─────────────────────────────────
section(20, 990, W - 40, 350, "검색과 RAG 색인", "엔티티 관계 없이 자기 키로 관리하는 색인. search_vectors는 pgvector 확장이 있을 때만 만든다", INDEX)
table("search_documents", 50, 1075, INDEX, [
    ("PK", "id", "bigint"), ("", "bank", "varchar(40)"), ("", "ref_id", "varchar(80)"),
    ("", "title", "varchar(200)"), ("", "body", "text"), ("", "search_text", "text"),
], "UQ (bank, ref_id), search_text에 pg_trgm GIN", w=440)
table("search_vectors", 540, 1075, INDEX, [
    ("PK", "kind", "varchar(16)"), ("PK", "ref", "varchar(160)"), ("", "content_hash", "varchar(64)"),
    ("", "embedding", "vector(768)"),
], "embedding에 HNSW 코사인 인덱스", w=440)
table("chatbot_chunks", 1030, 1075, INDEX, [
    ("PK", "hash", "varchar(64)"), ("", "source", "text"), ("", "title", "text"),
    ("", "body", "text"), ("", "embedding", "real[] 또는 vector(768)"),
], "쿠키 도우미가 찾는 공개 자료 조각", w=440)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans CJK KR', sans-serif" role="img" aria-labelledby="t">
<title id="t">나의쿠키 핵심 ERD</title>
<defs><filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0F172A" flood-opacity=".08"/></filter></defs>
<rect width="{W}" height="{H}" fill="#FFFFFF"/>
{chr(10).join(parts)}
</svg>
'''
OUT.write_text(svg, encoding="utf-8")
print(OUT)
