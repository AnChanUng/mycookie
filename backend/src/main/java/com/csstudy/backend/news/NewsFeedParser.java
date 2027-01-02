package com.csstudy.backend.news;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

// RSS 2.0과 Atom 피드에서 제목, 링크, 짧은 요약, 발행 시각만 뽑는다. 본문은 가져오지 않고 태그는 모두 걷어 낸다.
// 외부에서 받은 문서라 XXE를 막고, http(s)가 아닌 링크는 버린다.
public final class NewsFeedParser {

    private NewsFeedParser() {}

    // imageUrl은 피드 안에 있는 대표 이미지(NewsImages가 받는 곳만). 없으면 null이고 수집기가 글 페이지에서 찾는다
    public record Item(String title, String url, String summary, Instant publishedAt, String imageUrl) {
        public Item(String title, String url, String summary, Instant publishedAt) { this(title, url, summary, publishedAt, null); }
    }

    static final int MAX_ITEMS = 30;
    static final int TITLE_MAX = 300;
    static final int SUMMARY_MAX = 200;
    static final int URL_MAX = 1000;

    // 요일이 날짜와 맞지 않는 피드도 있어서(RFC 1123 파서는 거부한다) 요일을 떼고 읽는다
    private static final DateTimeFormatter RFC_OFFSET = DateTimeFormatter.ofPattern("d MMM yyyy HH:mm:ss Z", Locale.ENGLISH);
    private static final DateTimeFormatter RFC_ZONE = DateTimeFormatter.ofPattern("d MMM yyyy HH:mm:ss zzz", Locale.ENGLISH);

    public static List<Item> parse(byte[] xml) throws Exception {
        return parse(xml, null);
    }

    // baseUrl은 피드 주소. <link>/posts/1/</link>처럼 상대 주소만 적은 피드(카카오뱅크 등)는 피드 주소를 기준으로 완성한다
    public static List<Item> parse(byte[] xml, String baseUrl) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setExpandEntityReferences(false);
        Document doc = factory.newDocumentBuilder().parse(new ByteArrayInputStream(stripControlBytes(xml)));

        List<Element> entries = new ArrayList<>();
        NodeList rss = doc.getElementsByTagName("item");
        for (int i = 0; i < rss.getLength(); i++) entries.add((Element) rss.item(i));
        NodeList atom = doc.getElementsByTagName("entry");
        for (int i = 0; i < atom.getLength(); i++) entries.add((Element) atom.item(i));

        List<Item> items = new ArrayList<>();
        for (Element e : entries) {
            if (items.size() >= MAX_ITEMS) break;
            String title = clean(text(e, "title"), TITLE_MAX);
            String url = normalizeUrl(resolve(baseUrl, link(e)));
            if (title.isEmpty() || url == null) continue;
            String summary = digest(firstText(e, "description", "summary", "content:encoded", "content"),
                    firstText(e, "content:encoded", "content", "description"));
            items.add(new Item(title, url, summary.isEmpty() ? null : summary,
                    date(firstText(e, "pubDate", "published", "dc:date", "updated")), image(e, url)));
        }
        return List.copyOf(items);
    }

    // XML 1.0이 허용하지 않는 제어 문자(0x00~0x08, 0x0B, 0x0C, 0x0E~0x1F)가 섞인 피드가 있어(쿠팡 등) 읽기 전에 뺀다.
    // UTF-8에서는 이 값이 한글 같은 여러 바이트 문자 안에 나오지 않아 바이트 단위로 걸러도 안전하다
    static byte[] stripControlBytes(byte[] xml) {
        byte[] out = new byte[xml.length];
        int n = 0;
        for (byte b : xml) {
            int v = b & 0xFF;
            if (v < 0x20 && v != 0x09 && v != 0x0A && v != 0x0D) continue;
            out[n++] = b;
        }
        return n == xml.length ? xml : java.util.Arrays.copyOf(out, n);
    }

    // RSS는 <link>글자</link>, Atom은 <link href="..." rel="alternate"/>
    private static String link(Element entry) {
        String fallback = null;
        for (Node n = entry.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (!(n instanceof Element c) || !"link".equals(c.getTagName())) continue;
            String href = c.getAttribute("href");
            if (!href.isEmpty()) {
                String rel = c.getAttribute("rel");
                if (rel.isEmpty() || "alternate".equals(rel)) return href.trim();
                if (fallback == null) fallback = href.trim();
            } else if (!c.getTextContent().isBlank()) {
                return c.getTextContent().trim();
            }
        }
        return fallback == null ? "" : fallback;
    }

    // 대표 이미지: <media:thumbnail>, <media:content>, 그림 <enclosure> 순서로 보고, 없으면 본문 HTML의 첫 그림
    private static String image(Element entry, String itemUrl) {
        for (Node n = entry.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (!(n instanceof Element c)) continue;
            String tag = c.getTagName();
            boolean media = tag.equals("media:thumbnail") || tag.equals("media:content");
            boolean picture = tag.equals("enclosure") && c.getAttribute("type").toLowerCase(Locale.ROOT).startsWith("image/");
            if (!media && !picture) continue;
            String found = NewsImages.accept(c.getAttribute("url"), itemUrl);
            if (found != null) return found;
        }
        return NewsImages.firstImage(firstText(entry, "content:encoded", "content", "description", "summary"), itemUrl);
    }

    // 상대 주소만 피드 주소에 붙인다. javascript: 같은 다른 스킴은 절대 주소라 그대로 두고, 뒤에서 걸러진다
    static String resolve(String baseUrl, String raw) {
        if (baseUrl == null || raw == null || raw.isBlank()) return raw;
        try {
            URI uri = new URI(raw.trim());
            return uri.isAbsolute() ? raw : new URI(baseUrl).resolve(uri).toString();
        } catch (Exception e) {
            return raw;
        }
    }

    // 중첩된 <source><title> 같은 것을 읽지 않도록 바로 아래 자식만 본다
    private static String text(Element parent, String tag) {
        for (Node n = parent.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (n instanceof Element c && tag.equals(c.getTagName())) return c.getTextContent().trim();
        }
        return "";
    }

    private static String firstText(Element parent, String... tags) {
        for (String tag : tags) {
            String value = text(parent, tag);
            if (!value.isEmpty()) return value;
        }
        return "";
    }

    static Instant date(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String value = raw.trim();
        String noWeekday = value.replaceFirst("^[A-Za-z]{3,9},\\s*", "");
        try { return ZonedDateTime.parse(noWeekday, RFC_OFFSET).toInstant(); } catch (Exception ignored) { }
        try { return ZonedDateTime.parse(noWeekday, RFC_ZONE).toInstant(); } catch (Exception ignored) { }
        try { return OffsetDateTime.parse(value).toInstant(); } catch (Exception ignored) { }
        try { return Instant.parse(value); } catch (Exception ignored) { }
        return null;
    }

    // 피드에 본문이 있으면 문제, 조치, 결과를 다룬 문장을 원문 순서대로 발췌한다.
    // 본문이 없는 피드는 발행처의 요약만 사용한다.
    static String digest(String excerpt, String content) {
        String fallback = clean(excerpt, SUMMARY_MAX);
        String body = clean(content, 24000);
        if (body.length() <= fallback.length()) return fallback;
        String[] sentences = body.split("(?<=[.!?])\\s+");
        var chosen = new java.util.TreeSet<Integer>();
        for (var terms : TOPICS) {
            for (int i = 0; i < sentences.length; i++) {
                String sentence = sentences[i];
                if (sentence.length() < 22 || sentence.length() > 126 || sentence.endsWith("…")
                        || sentence.contains("http") || sentence.contains("{") || chosen.contains(i)) continue;
                if (terms.stream().anyMatch(sentence::contains)) {
                    chosen.add(i);
                    break;
                }
            }
        }
        String result = String.join(" ", chosen.stream().map(i -> sentences[i]).distinct().toList());
        return chosen.size() >= 2 && result.length() > fallback.length() ? result : fallback;
    }

    private static final List<List<String>> TOPICS = List.of(
            List.of("문제", "지연", "실패", "장애", "한계", "병목", "오류"),
            List.of("적용", "전환", "도입", "변경", "분리", "구현", "교체"),
            List.of("단축", "감소", "줄었", "줄일", "개선", "절감", "높아", "향상", "%"));


    static String clean(String raw, int max) {
        if (raw == null) return "";
        String text = raw.replaceAll("(?is)<(script|style)[^>]*>.*?</\\1>", " ")
                .replaceAll("(?s)<[^>]*>", " ")
                .replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">")
                .replace("&quot;", "\"").replace("&#39;", "'").replace("&amp;", "&")
                .replaceAll("[\\p{Cntrl}&&[^\\s]]", "")
                .replaceAll("\\s+", " ").trim();
        if (text.codePointCount(0, text.length()) <= max) return text;
        return text.substring(0, text.offsetByCodePoints(0, max - 1)).trim() + "…";
    }

    // http(s)만 허용하고, 추적용 쿼리(utm_*, fbclid, gclid)와 #조각을 뺀 주소를 돌려준다. 쓸 수 없으면 null
    static String normalizeUrl(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            URI uri = new URI(raw.trim());
            String scheme = uri.getScheme();
            if (scheme == null || !(scheme.equalsIgnoreCase("https") || scheme.equalsIgnoreCase("http")) || uri.getHost() == null) return null;
            String query = uri.getRawQuery();
            String kept = query == null ? null : java.util.Arrays.stream(query.split("&"))
                    .filter(p -> !p.isEmpty() && !p.toLowerCase(Locale.ROOT).startsWith("utm_")
                            && !p.toLowerCase(Locale.ROOT).startsWith("source=rss")
                            && !p.toLowerCase(Locale.ROOT).startsWith("fbclid") && !p.toLowerCase(Locale.ROOT).startsWith("gclid"))
                    .collect(Collectors.joining("&"));
            String path = uri.getRawPath() == null || uri.getRawPath().isEmpty() ? "/" : uri.getRawPath();
            // 이미 퍼센트 인코딩된 문자열을 그대로 이어 붙인다(URI 생성자에 나눠 넘기면 %가 다시 인코딩된다)
            String joined = scheme.toLowerCase(Locale.ROOT) + "://" + uri.getRawAuthority().toLowerCase(Locale.ROOT) + path
                    + (kept == null || kept.isEmpty() ? "" : "?" + kept);
            String out = new URI(joined).toASCIIString();
            return out.length() > URL_MAX ? null : out;
        } catch (Exception e) {
            return null;
        }
    }

    static String hash(String url) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(url.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
