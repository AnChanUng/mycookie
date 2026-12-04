#!/usr/bin/env python3
"""나의쿠키 전체 구조도(architecture.svg)를 만든다.

사용자 요청, 개발과 배포, 데이터, 모니터링, 외부 연동, 백업을 한 장에 그린다.
브랜드 아이콘은 simple-icons(npm, CC0) 패키지의 SVG를 그대로 넣는다.
  npm pack simple-icons@13.21.0 && tar xzf simple-icons-*.tgz
  python3 docs/architecture/build.py <simple-icons/package/icons 경로>
PNG는 같은 폴더의 render.mjs로 만든다(Playwright, Pretendard 글꼴).
"""
import re
import sys
from pathlib import Path

ICONS = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("package/icons")
OUT = Path(__file__).with_name("architecture.svg")
W, H = 1900, 1460

BRAND = {  # simple-icons 이름: 색
    "cloudflare": "F38020", "nginx": "009639", "springboot": "6DB33F", "postgresql": "4169E1",
    "docker": "2496ED", "ubuntu": "E95420", "github": "181717", "githubactions": "2088FF",
    "tailscale": "242424", "googledrive": "1A73E8", "mattermost": "0058CC", "googlegemini": "8E75B2",
    "google": "4285F4", "kakaotalk": "3C1E1E", "naver": "03C75A", "redis": "FF4438", "apachekafka": "231F20",
    "prometheus": "E6522C", "grafana": "F46800", "rss": "FFA500",
}

# simple-icons에 없는 일반 기호(24x24, 선)
GENERIC = {
    "browser": '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M2.5 8.5h19"/><circle cx="5.5" cy="6.3" r=".6"/><circle cx="7.8" cy="6.3" r=".6"/>',
    "person": '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    "lock": '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v3"/>',
    "archive": '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M4.5 9v10a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V9"/><path d="M10 13h4"/>',
    "laptop": '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
    "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
    "chat": '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    "pulse": '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
    "logs": '<path d="M5 6h14M5 10h14M5 14h10M5 18h7"/>',
    "shield": '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
}


def brand_path(name):
    svg = (ICONS / f"{name}.svg").read_text(encoding="utf-8")
    return re.search(r'<path d="([^"]+)"', svg).group(1)


def glyph(name, x, y, size, color=None):
    """(x, y)를 중심으로 size 크기의 아이콘"""
    s = size / 24
    tx, ty = x - size / 2, y - size / 2
    if name in GENERIC:
        c = color or "334155"
        return (f'<g transform="translate({tx} {ty}) scale({s})" fill="none" stroke="#{c}" stroke-width="1.7" '
                f'stroke-linecap="round" stroke-linejoin="round">{GENERIC[name]}</g>')
    c = color or BRAND[name]
    return f'<g transform="translate({tx} {ty}) scale({s})"><path d="{brand_path(name)}" fill="#{c}"/></g>'


def width_of(s, size):
    """한글은 넓게, 영문은 좁게 어림한 글자 폭"""
    return sum(size * (0.98 if ord(ch) > 0x2E80 else 0.56) for ch in s)


parts = []
add = parts.append


def text(x, y, s, size=14, weight=500, color="1E293B", anchor="middle"):
    add(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="#{color}" text-anchor="{anchor}">{s}</text>')


def tile(name, x, y, title, sub=None, icons=None, color=None):
    """AWS 구조도처럼 아이콘 칸 + 아래 이름"""
    add(f'<rect x="{x-34}" y="{y-34}" width="68" height="68" rx="14" fill="#fff" stroke="#E2E8F0" stroke-width="1.5" filter="url(#sh)"/>')
    if icons and len(icons) == 4:
        for (dx, dy), n in zip([(-11, -11), (11, -11), (-11, 11), (11, 11)], icons):
            add(glyph(n, x + dx, y + dy, 17))
    elif icons:
        for i, n in enumerate(icons):
            add(glyph(n, x - 18 + i * 18, y, 17))
    else:
        add(glyph(name, x, y, 36, color))
    text(x, y + 56, title, 14, 700)
    if sub:
        for i, line in enumerate(sub.split("\n")):
            text(x, y + 75 + i * 17, line, 12, 500, "64748B")


def group(x, y, w, h, label, color, icon=None, dash=False, fill="none"):
    d = ' stroke-dasharray="6 5"' if dash else ""
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{fill}" stroke="#{color}" stroke-width="1.6"{d}/>')
    cw = 26 + width_of(label, 13) + (22 if icon else 0)
    add(f'<rect x="{x}" y="{y}" width="{cw}" height="28" rx="12" fill="#{color}"/>')
    add(f'<rect x="{x}" y="{y+14}" width="14" height="14" fill="#{color}"/>')
    tx = x + 12
    if icon:
        add(glyph(icon, x + 22, y + 14, 15, "FFFFFF"))
        tx += 22
    text(tx, y + 19, label, 13, 700, "FFFFFF", "start")


def line(points, color="64748B", dash=False, lw=1.8):
    p = " ".join(f"{a},{b}" for a, b in points)
    d = ' stroke-dasharray="5 5"' if dash else ""
    add(f'<polyline points="{p}" fill="none" stroke="#{color}" stroke-width="{lw}"{d}/>')


def label(lx, ly, s):
    w = width_of(s, 12) + 16
    add(f'<rect x="{lx - w/2}" y="{ly - 13}" width="{w}" height="19" rx="9.5" fill="#fff"/>')
    text(lx, ly + 1, s, 12, 600, "475569")


def arrow(points, name=None, at=None, color="64748B", dash=False, lw=1.8):
    p = " ".join(f"{a},{b}" for a, b in points)
    d = ' stroke-dasharray="5 5"' if dash else ""
    add(f'<polyline points="{p}" fill="none" stroke="#{color}" stroke-width="{lw}"{d} marker-end="url(#ah)"/>')
    if name:
        label(*(at or ((points[0][0] + points[-1][0]) / 2, (points[0][1] + points[-1][1]) / 2 - 8)), name)


# ── 그룹 ─────────────────────────────────────────────
group(220, 120, 210, 450, "Cloudflare", "F38020", "cloudflare", fill="#FFF7ED")
group(220, 860, 210, 450, "GitHub", "24292F", "github", fill="#F8FAFC")
group(470, 50, 1000, 1320, "홈서버 (노트북, 메모리 8GB)", "475569", "laptop", fill="#F8FAFC")
group(490, 100, 960, 1250, "Windows + WSL2 Ubuntu 24.04", "E95420", "ubuntu", dash=True)
group(510, 150, 920, 680, "Docker Compose (서비스)", "2496ED", "docker", fill="#F0F7FF")
group(670, 195, 450, 220, "운영 (master)", "16A34A", dash=True, fill="#fff")
group(670, 440, 450, 220, "스테이징 (dev)", "CA8A04", dash=True, fill="#fff")
group(510, 860, 920, 250, "모니터링 (별도 Compose)", "F46800", "grafana", fill="#FFF7ED")
group(510, 1150, 920, 180, "호스트 (systemd 타이머)", "64748B", "clock", fill="#fff")
group(1500, 110, 370, 1230, "외부 서비스", "7C3AED", dash=True, fill="#FAF5FF")

# ── 아이콘 ───────────────────────────────────────────
tile("browser", 110, 250, "사용자")
tile("person", 110, 1080, "개발자")

tile("cloudflare", 325, 200, "DNS, HTTPS")
tile("cloudflare", 325, 330, "Tunnel")
tile("shield", 325, 470, "Access", "관리 화면 보호", color="F38020")

tile("github", 325, 940, "저장소")
tile("githubactions", 325, 1080, "GitHub Actions", "CI, Semgrep")
tile("chat", 325, 1220, "CodeRabbit", "AI 리뷰 댓글")

tile("cloudflare", 590, 410, "cloudflared")
tile("nginx", 760, 290, "nginx", "React 빌드")
tile("springboot", 1000, 290, "Spring Boot", "API, 검색, 쿠키 도우미")
tile("nginx", 760, 535, "nginx", "React 빌드")
tile("springboot", 1000, 535, "Spring Boot", "배포 전 확인")
tile("redis", 1300, 260, "Redis", "접속자, 요청 제한")
tile("apachekafka", 1300, 450, "Kafka", "제보, 메일 이벤트")
tile("postgresql", 1300, 640, "PostgreSQL 18", "pg_trgm, pgvector(선택)")
text(890, 805, "운영과 스테이징은 같은 PostgreSQL, Redis, Kafka를 쓰고 DB 이름, 키 앞머리, 토픽 이름으로 나눕니다", 12, 500, "64748B")

tile("grafana", 620, 990, "Grafana", "대시보드, 알림")
tile("prometheus", 820, 990, "Prometheus", "백엔드, 컨테이너 지표")
tile("logs", 1020, 990, "Loki", "로그 저장", color="F46800")
tile("pulse", 1220, 990, "Alloy", "컨테이너 로그 수집\n개인정보 가림", color="F46800")

tile("clock", 600, 1225, "자동 배포", "5분마다 새 커밋 빌드")
tile("pulse", 790, 1225, "상태 확인", "Mattermost 알림")
tile("tailscale", 980, 1225, "Tailscale")
tile("archive", 1300, 1225, "백업", "매일 04:00, gpg 암호화")

tile("googlegemini", 1685, 200, "Gemini API", "답변, 임베딩, 요약")
tile(None, 1685, 370, "소셜 로그인", "Google, Kakao, Naver\nGitHub, SSAFY", icons=["google", "kakaotalk", "naver", "github"])
tile("mail", 1685, 540, "SMTP 메일", "가입, 알림 메일", color="7C3AED")
tile("rss", 1685, 710, "블로그 RSS", "기술블로그 글 수집")
tile("github", 1685, 880, "GitHub 이슈", "사이트 제보")
tile("mattermost", 1685, 1050, "Mattermost", "장애, 상태 알림")
tile("googledrive", 1685, 1225, "Google Drive", "백업 사본")

# ── 사용자 요청 ───────────────────────────────────────
arrow([(146, 250), (289, 205)], "HTTPS", (220, 214))
arrow([(325, 264), (325, 294)])
arrow([(361, 330), (445, 330), (445, 410), (554, 410)], "Tunnel", (500, 398))
arrow([(626, 395), (650, 395), (650, 290), (724, 290)])
arrow([(626, 425), (650, 425), (650, 535), (724, 535)])
arrow([(796, 290), (964, 290)], "/api", (880, 280))
arrow([(796, 535), (964, 535)], "/api", (880, 525))

# 두 백엔드 → 데이터(묶음선)
line([(1036, 290), (1160, 290)])
line([(1036, 535), (1160, 535)])
line([(1160, 260), (1160, 640)])
arrow([(1160, 260), (1264, 260)], "상태", (1212, 250))
arrow([(1160, 450), (1264, 450)], "이벤트", (1212, 440))
arrow([(1160, 640), (1264, 640)], "JPA", (1212, 630))

# 백엔드 → 외부 서비스(버스)
EXT = "7C3AED"
line([(1000, 256), (1000, 128), (1485, 128), (1485, 1050)], EXT)
label(1240, 128, "외부 연동")
for y, s in [(200, "생성, 임베딩"), (370, "OAuth"), (540, "SMTP"), (710, "RSS"), (880, "API"), (1050, "웹훅")]:
    arrow([(1485, y), (1651, y)], s, (1568, y - 10), EXT)

# 모니터링
MON = "F46800"
arrow([(784, 990), (656, 990)], "지표", (720, 980), MON)
arrow([(1184, 990), (1056, 990)], "로그", (1120, 980), MON)
arrow([(1020, 956), (1020, 930), (640, 930), (640, 954)], None, None, MON)
arrow([(361, 470), (455, 470), (455, 905), (605, 905), (605, 954)], "관리자 접속", (530, 905), "475569", dash=True)

# 개발 흐름
arrow([(146, 1070), (289, 950)], "push, PR", (215, 1000))
arrow([(325, 1004), (325, 1044)], "CI", (352, 1024))
arrow([(361, 940), (450, 940), (450, 1225), (564, 1225)], "git pull", (507, 1213), "2496ED", dash=True)
arrow([(110, 1145), (110, 1395), (980, 1395), (980, 1292)], "SSH", (545, 1395), "475569", dash=True)

# 백업 흐름
BAK = "16A34A"
arrow([(1336, 640), (1400, 640), (1400, 1165), (1300, 1165), (1300, 1189)], "pg_dump", (1400, 905), BAK)
arrow([(1336, 1225), (1651, 1225)], "rclone", (1568, 1213), BAK)

legend_y = 1438
for i, (c, dash, s) in enumerate([("64748B", False, "사용자 요청"), (EXT, False, "외부 연동"), (MON, False, "모니터링"),
                                   ("2496ED", True, "배포"), (BAK, False, "백업"), ("475569", True, "운영 관리")]):
    x = 560 + i * 150
    d = ' stroke-dasharray="5 5"' if dash else ""
    add(f'<line x1="{x}" y1="{legend_y-4}" x2="{x+34}" y2="{legend_y-4}" stroke="#{c}" stroke-width="2"{d}/>')
    text(x + 42, legend_y, s, 12, 600, "475569", "start")

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif">
<defs>
  <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker>
  <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0F172A" flood-opacity=".08"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="#FFFFFF"/>
{chr(10).join(parts)}
</svg>
'''
OUT.write_text(svg, encoding="utf-8")
print(OUT)
