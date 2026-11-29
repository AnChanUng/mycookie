package com.csstudy.backend.news;

import java.net.URI;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 기술블로그 글의 대표 이미지(썸네일) 주소를 고르고 거른다. 이미지는 저장하지 않고 원래 주소만 기억한다.
// 화면이 이 주소를 그대로 불러오므로 보안 헤더(frontend/vercel.json의 img-src)에 연 곳만 받는다.
// 새 블로그를 추가하면서 이미지 주소가 다른 곳이면 HOSTS와 vercel.json에 같이 적는다(그다음 export-nginx-headers.mjs).
public final class NewsImages {

    private NewsImages() {}

    static final int URL_MAX = 1000;

    static final Set<String> HOSTS = Set.of(
            "cdn-images-1.medium.com", "miro.medium.com",
            "img1.kakaocdn.net", "blog.kakaocdn.net", "img1.daumcdn.net",
            "tech.kakaopay.com", "tech.kakaobank.com", "techblog.lycorp.co.jp",
            "techblog.woowahan.com", "techblog.woowa.in", "static.toss.im",
            "oliveyoung.tech", "tech.inflab.com", "image.toast.com", "hyperconnect.github.io");

    private static final Pattern META = Pattern.compile("<meta\\b[^>]*>", Pattern.CASE_INSENSITIVE);
    private static final Pattern ATTR = Pattern.compile("([a-zA-Z:-]+)\\s*=\\s*(\"([^\"]*)\"|'([^']*)')");
    private static final Pattern IMG = Pattern.compile("<img\\b[^>]*?\\bsrc\\s*=\\s*[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE);

    /** 쓸 수 있는 이미지 주소면 https 절대 주소로, 아니면 null. base는 상대 주소를 풀 기준(글 주소) */
    static String accept(String raw, String base) {
        if (raw == null || raw.isBlank()) return null;
        String value = raw.trim().replace("&amp;", "&");
        try {
            URI uri = new URI(value);
            if (!uri.isAbsolute() && base != null) uri = new URI(base).resolve(uri);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) return null;
            if (!HOSTS.contains(uri.getHost().toLowerCase(Locale.ROOT))) return null;
            // 미디엄 피드 본문 끝의 방문 집계 그림(1픽셀)은 이미지가 아니다
            if (uri.getRawPath() != null && uri.getRawPath().contains("/_/stat")) return null;
            String out = uri.toASCIIString();
            return out.length() > URL_MAX ? null : out;
        } catch (Exception e) {
            return null;
        }
    }

    /** 피드 본문(HTML)에 나온 이미지 중 쓸 수 있는 첫 번째 */
    static String firstImage(String html, String base) {
        if (html == null || html.isEmpty()) return null;
        Matcher m = IMG.matcher(html);
        while (m.find()) {
            String found = accept(m.group(1), base);
            if (found != null) return found;
        }
        return null;
    }

    /** 글 페이지의 대표 이미지(og:image, 없으면 twitter:image) */
    static String fromPage(String html, String pageUrl) {
        if (html == null || html.isEmpty()) return null;
        String twitter = null;
        Matcher meta = META.matcher(html);
        while (meta.find()) {
            String key = null, content = null;
            Matcher a = ATTR.matcher(meta.group());
            while (a.find()) {
                String name = a.group(1).toLowerCase(Locale.ROOT);
                String val = a.group(3) != null ? a.group(3) : a.group(4);
                if (name.equals("property") || name.equals("name")) key = val.toLowerCase(Locale.ROOT);
                else if (name.equals("content")) content = val;
            }
            if (key == null || content == null) continue;
            if (key.equals("og:image") || key.equals("og:image:url") || key.equals("og:image:secure_url")) {
                String found = accept(content, pageUrl);
                if (found != null) return found;
            } else if (twitter == null && (key.equals("twitter:image") || key.equals("twitter:image:src"))) {
                twitter = accept(content, pageUrl);
            }
        }
        return twitter;
    }
}
