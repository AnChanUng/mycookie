package com.csstudy.backend.service;

import com.csstudy.backend.news.NewsArticle;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 구독 메일 본문. 웹 필수지식 문답 하나를 중심으로 같은 분야 문답, 꼬리질문, 체크리스트, 참고 자료를 엮어 긴 학습 편지를 만든다.
// 문답 원본: frontend/src/data/webEssentials.ts → scripts/export-web-essentials.mjs → newsletter/web-essentials.json
@Component
public class NewsletterLetter {

    public record Reference(String title, String url) {}
    public record Item(String id, String topic, String title, String question, String answer, List<Reference> references) {}
    public record Letter(String subject, String text, String html) {}

    private static final Pattern BOLD = Pattern.compile("\\*\\*(.+?)\\*\\*");
    private static final Pattern CODE = Pattern.compile("`([^`]+)`");
    private final List<Item> items;

    private final InterviewPlan plan;

    public NewsletterLetter(ObjectMapper json, InterviewPlan plan) throws IOException {
        this.plan = plan;
        try (InputStream in = new ClassPathResource("newsletter/web-essentials.json").getInputStream()) {
            this.items = List.copyOf(json.readValue(in, new TypeReference<List<Item>>() {}));
        }
        if (items.isEmpty()) throw new IllegalStateException("newsletter/web-essentials.json이 비어 있습니다");
    }

    public int size() {
        return items.size();
    }

    public Letter build(int index, String baseUrl, String unsubscribeUrl) {
        Item main = items.get(Math.floorMod(index, items.size()));
        List<Item> topic = new ArrayList<>();
        int start = items.indexOf(main);
        for (int i = 1; i < items.size(); i++) {
            Item next = items.get((start + i) % items.size());
            if (next.topic().equals(main.topic())) topic.add(next);
        }
        List<Item> related = topic.subList(0, Math.min(3, topic.size()));
        List<Item> followUps = topic.subList(related.size(), topic.size());
        String studyUrl = baseUrl + "/web-essentials#" + main.id();

        Doc doc = new Doc();
        doc.title("마이쿠키 웹 필수지식 #" + (Math.floorMod(index, items.size()) + 1) + " | " + main.topic());
        doc.line("오늘 함께 볼 주제는 **" + main.title() + "**입니다.");
        doc.line("출근길이나 등굣길에 5분만 읽고, 마지막에 문제를 풀며 내 말로 정리해 보세요.");
        doc.button("문제 풀러 가기", studyUrl);

        doc.heading("1. 오늘의 질문");
        doc.line("**Q. " + main.question() + "**");

        doc.heading("2. 답을 보기 전에 1분만 생각해 보기");
        doc.bullet("이 질문의 핵심 개념을 한 문장으로 말하면 무엇일까요?");
        doc.bullet("실제 서비스에서 이 개념이 쓰이는 장면을 하나 떠올려 보세요.");
        doc.bullet("이 방식을 고르면 무엇을 얻고 무엇을 포기하나요?");
        doc.bullet("면접관이 \"왜요?\"라고 한 번 더 묻는다면 어떻게 답할까요?");

        doc.heading("3. 모범답안");
        doc.answer(main.answer());

        Set<String> keywords = new LinkedHashSet<>();
        Matcher bold = BOLD.matcher(main.answer());
        while (bold.find()) keywords.add(bold.group(1));
        doc.heading("4. 오늘의 핵심 정리");
        for (String keyword : keywords) doc.bullet(keyword);
        doc.bullet("\"" + main.title() + "\"을 30초 안에 설명할 수 있다면 오늘 공부는 성공입니다.");

        if (!related.isEmpty()) {
            doc.heading("5. 같은 분야에서 함께 보면 좋은 문답 (" + main.topic() + ")");
            int n = 1;
            for (Item item : related) {
                doc.subheading("5-" + n++ + ". " + item.title());
                doc.line("**Q. " + item.question() + "**");
                doc.answer(item.answer());
            }
        }

        doc.heading("6. 면접 꼬리질문 연습");
        for (Item item : followUps) doc.bullet(item.question());
        doc.bullet(main.title() + "을 실제 프로젝트에 적용했다면, 어떤 문제를 풀려고 했나요?");
        doc.bullet("같은 문제를 다른 방법으로 푼다면 무엇이 달라지나요?");
        doc.bullet("이 설계가 실패하거나 장애가 나는 상황은 언제일까요? 어떻게 알아챌 수 있나요?");

        doc.heading("7. 면접에서 30초로 답하는 틀");
        doc.bullet("정의: " + main.title() + "이 무엇인지 한 문장으로 말합니다.");
        doc.bullet("이유: 왜 필요한지, 없으면 어떤 문제가 생기는지 말합니다.");
        doc.bullet("예시: 직접 해 본 프로젝트나 익숙한 서비스의 장면을 하나 듭니다.");
        doc.bullet("한계: 이 방식의 비용이나 주의할 점을 덧붙이면 답이 단단해집니다.");

        doc.heading("8. 오늘의 셀프 체크");
        doc.bullet("[ ] 모범답안을 보지 않고 핵심 문장을 말할 수 있다.");
        doc.bullet("[ ] 비슷한 개념과 무엇이 다른지 설명할 수 있다.");
        doc.bullet("[ ] 실제로 쓰이는 예시를 하나 이상 들 수 있다.");
        doc.bullet("[ ] 꼬리질문 중 하나에 내 말로 답해 보았다.");

        List<Reference> refs = new ArrayList<>(main.references());
        for (Item item : related) for (Reference r : item.references()) if (!refs.contains(r)) refs.add(r);
        if (!refs.isEmpty()) {
            doc.heading("9. 더 깊이 읽을 자료");
            for (Reference r : refs) doc.link(r.title(), r.url());
        }

        doc.heading("오늘의 마무리");
        doc.line("읽기만 하면 금방 잊어버려요. 지금 바로 문제를 풀고 내 답을 적어 보세요.");
        doc.button("문제 풀러 가기", studyUrl);
        doc.link("오늘의 CS 5문제도 풀기", baseUrl + "/");
        doc.footer("이 메일은 마이쿠키에서 학습 메일 구독을 신청하고 확인 링크를 누른 분께 보냅니다.",
                "수신 거부", unsubscribeUrl);

        return new Letter("[마이쿠키] " + main.title() + " | 웹 필수지식", doc.text.toString(), doc.html());
    }


    private static final java.time.ZoneId SEOUL = java.time.ZoneId.of("Asia/Seoul");
    private static final java.time.format.DateTimeFormatter DATE = java.time.format.DateTimeFormatter.ofPattern("yyyy.MM.dd");

    /** 메일에 싣는 읽을거리 한 편. date와 summary는 비어 있을 수 있다. related는 오늘 질문과 이어지는 글인지 */
    public record Reading(String company, String title, String url, String date, String summary, String source, boolean related) {
        public Reading(String company, String title, String url, String date, String summary, String source) {
            this(company, title, url, date, summary, source, true);
        }

        public Reading unrelated() {
            return new Reading(company, title, url, date, summary, source, false);
        }

        public static Reading of(NewsArticle a) {
            String summary = a.getSummary() == null ? "" : a.getSummary().strip();
            summary = summary.replace(" · ", ", ").replace("·", ", ");
            return new Reading(a.getCompany(), a.getTitle(), a.getUrl(), DATE.format(a.getPublishedAt().atZone(SEOUL)), summary, a.getSourceName());
        }

        public static Reading of(NewsletterDailySets.Blog b) {
            return new Reading(b.company(), b.title(), b.url(), b.published() == null ? "" : b.published(), b.note() == null ? "" : b.note(), null);
        }
    }

    public Letter buildDaily(int day, NewsletterBasicQuestions.BasicQuestion q, String questionUrl,
                             List<Reading> recent, Reading trend, String practiceUrl, String baseUrl, String unsubscribeUrl) {
        var lesson = plan.lessons.get(q.file());
        Doc doc = new Doc();
        doc.title("마이쿠키 오늘의 학습 #" + day + "   |   약 10분");
        doc.hero("1. 면접 질문", lesson.title());
        if (lesson.modelAnswer() == null && !q.question().equals(lesson.title())) doc.line(q.question());
        doc.heading("답변 예시");
        doc.line(lesson.reply(q));
        for (String p : q.explanation()) doc.answer(p);
        if (!q.pitfall().isBlank()) doc.note(q.pitfall());
        if (!q.tip().isBlank()) doc.answer(q.tip());
        doc.button("면접 노트 보기", questionUrl);

        doc.section("2. 꼬리질문");
        for (var f : q.followUps()) {
            doc.subheading(f.q());
            doc.line(f.a());
        }
        doc.subheading(lesson.ask());
        doc.line(lesson.answer());
        for (String file : lesson.related()) {
            var other = plan.questions.get(file);
            doc.subheading(plan.lessons.get(file).title());
            doc.line(plan.lessons.get(file).reply(other));
            if (!other.pitfall().isBlank()) doc.note(other.pitfall());
        }

        doc.section("3. 기술블로그");
        var readings = plan.supplement(day, recent);
        if (readings.isEmpty()) doc.line("오늘은 소개할 기술블로그 글이 없습니다.");
        for (Reading article : readings) {
            reading(doc, article, recent.contains(article) ? "" : "지난 글 / ");
        }
        if (trend != null) reading(doc, trend, "기업 소식 / ");

        doc.section("4. 실전 문제와 해설");
        var drills = new ArrayList<NewsletterDailySets.Question>();
        var used = new LinkedHashSet<Integer>();
        for (int id : lesson.sets()) addCase(doc, id, used, drills);
        for (String file : lesson.related()) {
            if (doc.length() >= 3950) break;
            for (int id : plan.lessons.get(file).sets()) {
                if (used.size() >= 3) break;
                addCase(doc, id, used, drills);
            }
        }
        if (doc.length() < 4100) {
            doc.heading("확인 문제");
            for (var drill : drills) {
                quiz(doc, drill);
                if (doc.length() >= 4100) break;
            }
        }
        doc.section("5. 핵심 정리");
        doc.line(lesson.summary());
        if (practiceUrl != null) doc.link("오늘의 실무 문제 풀기", practiceUrl);
        doc.footer("마이쿠키 학습 메일 구독자에게 보내는 메일입니다.", "수신 거부", unsubscribeUrl);
        String subject = "[마이쿠키] 오늘의 학습 #" + day + " | " + lesson.title();
        return new Letter(subject, clean(doc.text.toString()), clean(doc.html()));
    }

    private static String clean(String content) {
        return content.replace("\u00b7", ", ");
    }

    private static void reading(Doc doc, Reading article, String prefix) {
        doc.subheading(prefix + article.company() + (article.date().isBlank() ? "" : " / " + article.date()));
        doc.link(article.title(), article.url());
        if (!article.summary().isBlank()) doc.line(article.summary());
    }

    private void addCase(Doc doc, int id, Set<Integer> used, List<NewsletterDailySets.Question> drills) {
        if (!used.add(id)) return;
        var set = plan.cases.get(id);
        doc.heading(set.theme());
        quiz(doc, set.question());
        var references = new LinkedHashSet<NewsletterConcepts.Source>();
        for (String slug : set.concepts()) {
            var c = plan.concepts.get(slug);
            doc.subheading(c.term());
            for (String p : c.body()) doc.line(p);
            references.add(c.sources().get(0));
        }
        for (var source : references) doc.link(source.title(), source.url());
        drills.addAll(set.practice());
    }

    private static void quiz(Doc doc, NewsletterDailySets.Question q) {
        if (q.context() != null && !q.context().isBlank()) doc.line(q.context());
        if (q.code() != null && !q.code().isBlank()) doc.code(q.code());
        doc.subheading(q.prompt());
        for (int i = 0; i < q.options().size(); i++) doc.line("①②③④".charAt(i) + " " + q.options().get(i));
        doc.note("정답 " + "①②③④".charAt(q.answer()));
        for (String p : q.explanation()) doc.line(p);
    }

    // 글자 본문과 HTML 본문을 함께 만든다
    private static final class Doc {
        final StringBuilder text = new StringBuilder();
        final StringBuilder html = new StringBuilder();

        int length() { return text.toString().replaceAll("https?://\\S+|\\s", "").length(); }

        void title(String value) {
            text.append(plain(value)).append("\n\n");
            html.append("<h1 style=\"font-size:20px;margin:0 0 16px;color:#1f2a44\">").append(inline(value)).append("</h1>");
        }

        // 메일 맨 위의 큰 질문 상자
        void hero(String label, String value) {
            text.append("[").append(label).append("]\n").append(plain(value)).append("\n\n");
            html.append("<div style=\"margin:0 0 18px;padding:28px 22px;border-radius:16px;background:#4f46e5;color:#ffffff;text-align:center\">")
                    .append("<p style=\"margin:0 0 12px;font-size:14px;font-weight:700;opacity:.85\">").append(escape(label)).append("</p>")
                    .append("<p style=\"margin:0;font-size:21px;font-weight:800;line-height:1.45\">").append(escape(plain(value))).append("</p></div>");
        }

        // 큰 칸을 나누는 제목(1, 2, 3번 칸)
        void section(String value) {
            text.append("\n\n==== ").append(plain(value)).append(" ====\n");
            html.append("<h2 style=\"font-size:19px;margin:40px 0 12px;padding-top:24px;border-top:2px solid #e2e8f0;color:#4338ca\">")
                    .append(inline(value)).append("</h2>");
        }

        void heading(String value) {
            text.append("\n[").append(plain(value)).append("]\n");
            html.append("<h2 style=\"font-size:17px;margin:28px 0 10px;color:#1f2a44;border-left:4px solid #6366f1;padding-left:8px\">")
                    .append(inline(value)).append("</h2>");
        }

        void subheading(String value) {
            text.append("\n").append(plain(value)).append("\n");
            html.append("<h3 style=\"font-size:15px;margin:18px 0 6px;color:#334155\">").append(inline(value)).append("</h3>");
        }

        void line(String value) {
            text.append(plain(value)).append("\n");
            html.append("<p style=\"margin:6px 0\">").append(inline(value)).append("</p>");
        }

        void note(String value) {
            text.append("(").append(plain(value)).append(")\n");
            html.append("<p style=\"margin:10px 0;padding:10px 12px;background:#f1f5f9;border-radius:8px;font-size:13px;color:#475569\">")
                    .append(inline(value)).append("</p>");
        }

        void code(String value) {
            html.append("<pre style=\"margin:10px 0;padding:12px 14px;background:#0f172a;color:#e2e8f0;border-radius:8px;font-size:12.5px;line-height:1.55;white-space:pre-wrap;word-break:break-all\">");
            for (String row : value.split("\n")) {
                text.append("    ").append(row).append("\n");
                html.append(escape(row)).append("\n");
            }
            html.append("</pre>");
        }

        void bullet(String value) {
            text.append("- ").append(plain(value)).append("\n");
            html.append("<p style=\"margin:4px 0 4px 12px\">• ").append(inline(value)).append("</p>");
        }

        void link(String label, String url) {
            text.append("- ").append(label).append(": ").append(url).append("\n");
            html.append("<p style=\"margin:4px 0 4px 12px\">• <a href=\"").append(attr(url)).append("\" style=\"color:#4f46e5\">")
                    .append(escape(label)).append("</a></p>");
        }

        // 용어(링크) — 한 줄 정리 · 자세히 보기
        void concept(String term, String summary, String url) {
            text.append("- ").append(plain(term)).append(": ").append(plain(summary)).append("\n  자세히 보기: ").append(url).append("\n");
            html.append("<p style=\"margin:8px 0 8px 12px\">• <a href=\"").append(attr(url)).append("\" style=\"color:#4f46e5;font-weight:700\">")
                    .append(escape(plain(term))).append("</a> — ").append(inline(summary)).append(" <a href=\"").append(attr(url))
                    .append("\" style=\"color:#4f46e5;font-size:13px;white-space:nowrap\">자세히 보기 →</a></p>");
        }

        // 고를 수 있는 보기: 글자 본문은 "① 보기: 주소", HTML은 보기 전체를 누르는 상자
        void option(String mark, String label, String url) {
            text.append(mark).append(" ").append(plain(label)).append(": ").append(url).append("\n");
            html.append("<p style=\"margin:6px 0\"><a href=\"").append(attr(url))
                    .append("\" style=\"display:block;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;color:#1e293b;text-decoration:none\">")
                    .append("<strong style=\"color:#4f46e5\">").append(escape(mark)).append("</strong> ").append(inline(label)).append("</a></p>");
        }

        void button(String label, String url) {
            text.append("\n▶ ").append(label).append(": ").append(url).append("\n");
            html.append("<p style=\"margin:20px 0\"><a href=\"").append(attr(url))
                    .append("\" style=\"display:inline-block;background:#6366f1;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px\">")
                    .append(escape(label)).append(" →</a></p>");
        }

        void footer(String note, String label, String url) {
            text.append("\n").append(note).append("\n").append(label).append(": ").append(url).append("\n");
            html.append("<hr style=\"border:none;border-top:1px solid #e2e8f0;margin:28px 0 12px\"><p style=\"font-size:12px;color:#64748b\">")
                    .append(escape(note)).append(" <a href=\"").append(attr(url)).append("\" style=\"color:#64748b\">")
                    .append(escape(label)).append("</a></p>");
        }

        // 문단은 문장 단위로, 목록 · 표 · 코드 줄은 한 줄씩 옮긴다
        void answer(String markdown) {
            boolean code = false;
            for (String paragraph : markdown.split("\\n\\s*\\n")) {
                String[] rows = paragraph.split("\\n");
                boolean structured = code || paragraph.startsWith("```") || paragraph.startsWith("**") || rows.length > 1;
                if (!structured) {
                    for (String sentence : paragraph.trim().split("(?<=[.!?])\\s+")) {
                        if (!sentence.isBlank()) line(sentence);
                    }
                    continue;
                }
                for (String row : rows) {
                    if (row.startsWith("```")) { code = !code; continue; }
                    if (row.isBlank() || row.matches("^\\|?\\s*:?-{3,}.*")) continue;
                    if (code) { text.append("    ").append(row).append("\n"); html.append("<pre style=\"margin:0;background:#f1f5f9;padding:2px 8px;font-size:13px;white-space:pre-wrap;word-break:break-all\">").append(escape(row)).append("</pre>"); }
                    else if (row.matches("^\\s*([-*]|\\d+\\.)\\s+.*")) bullet(row.replaceFirst("^\\s*([-*]|\\d+\\.)\\s+", ""));
                    else line(row);
                }
            }
        }

        String html() {
            // 폰 메일 앱에서 글자가 작게 줄어들지 않게 viewport를 넣고, 한글은 단어 중간에서 꺾이지 않게 한다
            return "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head><body style=\"margin:0;background:#f8fafc\"><div style=\"max-width:640px;margin:0 auto;padding:24px 20px;"
                    + "font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:15px;line-height:1.7;color:#1e293b;background:#ffffff;word-break:keep-all;overflow-wrap:anywhere\">"
                    + html + "</div></body></html>";
        }

        private static String plain(String value) {
            return CODE.matcher(BOLD.matcher(value).replaceAll("$1")).replaceAll("$1");
        }

        private static String inline(String value) {
            String escaped = escape(value);
            escaped = BOLD.matcher(escaped).replaceAll("<strong>$1</strong>");
            return CODE.matcher(escaped).replaceAll("<code style=\"background:#f1f5f9;padding:1px 4px;border-radius:4px\">$1</code>");
        }

        private static String escape(String value) {
            return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
        }

        private static String attr(String url) {
            return escape(url.startsWith("https://") || url.startsWith("http://") ? url : "#");
        }
    }
}
