package com.csstudy.backend.service;

import java.util.Map;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/** Compact action labels use all named actions. A slash alone is not evidence. */
final class GradingPhrase {
    private GradingPhrase() {}

    // Only expand coordinated labels with a shared noun. I/O and TCP/IP are atomic.
    static List<GradingKeyword> components(String name) {
        String[] words = name.split(" ");
        if (words.length < 2 || !name.matches("[가-힣A-Za-z /]+")) return List.of();
        for (int i = 0; i < words.length; i++) {
            if (!words[i].contains("/")) continue;
            String[] parts = words[i].split("/", -1);
            if (parts.length != 2 || parts[0].length() < 2 || parts[1].length() < 2
                    || words[i].equalsIgnoreCase("TCP/IP")) return List.of();
            var items = new java.util.ArrayList<GradingKeyword>();
            for (String part : parts) {
                words[i] = part;
                String item = String.join(" ", words);
                var forms = item.endsWith(" OUTER JOIN") ? Set.of(item, item.replace(" OUTER", "")) : Set.of(item);
                items.add(new GradingKeyword(item, forms));
            }
            return items;
        }
        return List.of();
    }

    private static final Map<String, Pattern> TERMS = Map.of(
            "인접", Pattern.compile("인접|이웃|\\b(?:adjacent|neighbou?ring)\\b"),
            "요소", Pattern.compile("요소|원소|항목|값|\\b(?:elements?|items?|values?)\\b"),
            "비교", Pattern.compile("비교|\\bcompar(?:e[sd]?|ing)\\b"),
            "교환", Pattern.compile("교환|바꾼|바꾸|\\b(?:swap(?:s|ped|ping)?|exchange[sd]?)\\b"),
            "삽입", Pattern.compile("삽입|\\binsert(?:s|ion|ed)?\\b"),
            "삭제", Pattern.compile("삭제|\\bdelet(?:e[sd]?|ion)\\b")
    );

    private static final Pattern MIDPOINT = Pattern.compile(
            "(?:중간|중앙|가운데)\\s*(?:원소|값|요소|항목).{0,20}(?:비교|대조)"
            + "|\\[\\s*(?:mid|middle)\\s*]\\s*(?:==|[<>]=?)\\s*\\w+");
    private static final Pattern MINIMUM_CHOICE = Pattern.compile(
            "(?:최소\\s*거리|가장\\s*짧은\\s*거리|거리가\\s*(?:가장\\s*짧|최소)).{0,20}(?:선택|선정|뽑|꺼내|고른)");

    private static final Pattern SIDE_OR_SIZE = Pattern.compile(
            "(왼쪽|오른쪽)((?:(?:자식|서브트리|하위트리|부분트리|노드|모든|전체|키|값|의|에|있는|들){0,8})보다)?"
            + "|(작(?:은|고|으|다|게|아|습|음|거나|지)|낮|미만|이하)|(크(?!기)|큰|큽|큼|클|커|높(?!이)|초과|이상)");
    private static final String SIDE = "[^<>≤≥,]*";
    private static final Pattern ORDERED_SYMBOLS = Pattern.compile(
            "왼쪽" + SIDE + "[<≤]|오른쪽" + SIDE + "[>≥]=?" + SIDE + "[>≥]" + SIDE + "왼쪽");
    private static final Pattern REVERSED_SYMBOLS = Pattern.compile(
            "오른쪽" + SIDE + "[<≤]|왼쪽" + SIDE + "[>≥]|[>≥]" + SIDE + "오른쪽");

    // 왼쪽·오른쪽이 나온 순서대로 크기 표현을 짝짓는다. "왼쪽보다 크고"는 왼쪽이 작다는 뜻이다.
    private static boolean ordersChildren(String answer) {
        String text = answer.replaceAll("\\s+", "")
                .replaceAll("[<≤]=?[^<>≤≥,]{0,20}?면", "작으면").replaceAll("[>≥]=?[^<>≤≥,]{0,20}?면", "크면");
        if (REVERSED_SYMBOLS.matcher(text).find()) return false;
        if (ORDERED_SYMBOLS.matcher(text).find()) return true;
        var sides = new java.util.ArrayList<Boolean>(); // 왼쪽(작아야 하는 쪽)이면 true
        var flips = new java.util.ArrayList<Boolean>();
        var sizes = new java.util.ArrayList<Boolean>(); // 작다면 true
        int sidesBeforeSize = 0;
        var tokens = SIDE_OR_SIZE.matcher(text);
        while (tokens.find()) {
            if (tokens.group(1) != null) {
                sides.add(tokens.group(1).equals("왼쪽"));
                flips.add(tokens.group(2) != null);
            } else {
                if (sizes.isEmpty()) sidesBeforeSize = sides.size();
                sizes.add(tokens.group(3) != null);
            }
        }
        // "왼쪽과 오른쪽 모두 작다"처럼 크기 하나를 두 쪽에 함께 쓴 문장은 제외한다.
        if (sizes.size() == 1 && sidesBeforeSize > 1) return false;
        boolean left = false;
        for (int i = 0; i < Math.min(sides.size(), sizes.size()); i++) {
            if (sides.get(i) != (sizes.get(i) != flips.get(i))) return false;
            left |= sides.get(i);
        }
        return left;
    }

    static boolean matches(String form, String answer) {
        if (form.equals("중간값 비교") && MIDPOINT.matcher(answer).find()) return true;
        if (form.equals("그리디 알고리즘") && MINIMUM_CHOICE.matcher(answer).find()) return true;
        if (form.equals("왼쪽 < 부모 < 오른쪽")) return ordersChildren(answer);
        if (form.equals("상태 변화 알림")) {
            return answer.matches(".*상태[가를의]?\\s*(?:변화|변경|바뀌).*")
                    && answer.matches(".*(?:알린|알리|알림|통지|통보).*");
        }
        if (form.equals("인접 요소 비교")) {
            return TERMS.get("인접").matcher(answer).find() && TERMS.get("요소").matcher(answer).find()
                    && TERMS.get("비교").matcher(answer).find();
        }
        if (form.equals("조건부 교환")) {
            return TERMS.get("교환").matcher(answer).find()
                    && answer.matches(".*(?:크면|크다면|작으면|작다면|맞지 않으면|틀리면|바뀌어 있으면|잘못되면|어긋나면|역순이면|when needed|if necessary|out of order).*");
        }
        if (!form.matches("[가-힣a-zA-Z /]+")) return false;
        if (!form.contains("/")) {
            // Keep every word of the concept, allowing particles between them.
            String[] words = form.toLowerCase(java.util.Locale.ROOT).split(" +");
            if (words.length < 2 || !form.matches(".*[가-힣].*")) return false;
            String join = "(?:은|는|이|가|을|를|의|한|된|으로|로|에|에서|하는|적인|적으로)?\\s+";
            return Pattern.compile("(?<![불비역])" + String.join(join, words)).matcher(answer).find();
        }
        if (!form.matches(".*[가-힣].*")) return false;
        for (String part : form.toLowerCase(java.util.Locale.ROOT).split("[ /]+")) {
            var term = TERMS.get(part);
            if (term == null ? !answer.contains(part) : !term.matcher(answer).find()) return false;
        }
        return true;
    }
}
