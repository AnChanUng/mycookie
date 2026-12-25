package com.csstudy.backend.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import static com.csstudy.backend.practice.WrittenClaims.*;

/** Only give credit for a term used in an explanation. This is not a factual correctness check. */
final class GradingEvidence {
    private static final Pattern LIST_MARKER = Pattern.compile("^\\d+[.)]\\h+");
    private static final Pattern DECIMAL = Pattern.compile("(?<=\\d)\\.(?=\\d)");
    private static final Pattern VALUE = Pattern.compile("(?:음|함|됨|임)$|\\d");
    private static final Pattern DIVIDER = Pattern.compile("[\\p{InBoxDrawing} \\t]+");
    private static final Pattern KOREAN = Pattern.compile("[가-힣]");
    private static final Pattern REVERSAL = Pattern.compile(
            "^(?:이|그|위|앞의|방금)\\s*(?:설명|주장|말|내용|문장|것|답변|생각)");
    private static final Pattern NEGATIVE = Pattern.compile(
            "지\\s*(?:않|못)(?!으면\\s)|아니(?:다|라|었)|아닙|필요(?:가)?\\s*없|(?:^|\\s)안\\s+");
    private static final Pattern PREDICATE = Pattern.compile(
            "[가-힣](?:다|요|함|됨|음|하며|지만|하는|되는|한다면|않고|해야|하여|되어|한다는)$"
            + "|(?i:\\b(?:is|are|does|allows|ensures|provides|uses|prevents|requires|compares?|swaps?|exchanges?)\\b)");
    private static final Pattern GENERIC_CONTEXT = Pattern.compile(
            "(?:먼저|첫째|둘째|반면|예를들어|예시|장점|단점|장단점|차이점|특징|개념|과|와|및|을|를|의){0,16}(?:비교|설명|나열|소개)(?:한다|합니다)");
    private static final Pattern FILLER = Pattern.compile(
            "(?:^|\\s)(?:장점|단점|이점|예시|비교|차이|먼저|첫째|반면|예를 들어|장단점)(?=\\s|$)");
    private static final Pattern SEPARATORS = Pattern.compile("[\\p{P}\\p{S}\\d\\s]+");
    // 제한된 주어-목적어-서술어 형태만 비교한다. 수식어를 문장 전체에서 지우지 않는다.
    private static final Pattern STATEMENT = Pattern.compile(
            "^(.{1,60}?)(?:은|는|이|가)\\s+((?:[가-힣a-z]{1,15}\\s+){0,2})"
            + "([가-힣a-z]+)(?:을|를)\\s+([가-힣]+)(하지\\s*않(?:는다|습니다)|한다|합니다)$");
    private static final Pattern SCOPE = Pattern.compile(
            "반대|반전|역순|아닌|제외|무관|다른|모든|항상|절대|전혀|일부|오직|결코|반드시|경우|조건"
            + "|(?:만|거나|지만|않는|못하는|없는|대신|외에|까지|뿐)(?:\\s|$)");
    private static final Pattern COPULA = Pattern.compile("^(?:이다|입니다|다|임|이에요|예요|이야)?$");
    private static final Pattern MENTION_ONLY = Pattern.compile(
            "(?:라는|이라는|란)\\s*(?:용어|단어|이름|말|키워드)(?:만|를|을|가|이|이다|입니다|뿐)?\\s*"
            + "(?:들어|들었|알고|나열|언급|적었|쓴|썼|있|$)|(?:무엇인지|뭔지|잘)\\s*모르"
            + "|(?:모르겠|모른다|모릅니다|몰라요?|모르지만|모르$|설명할\\s*수\\s*없)");
    // "내부 구현을 몰라도", "서버는 이전 요청을 모른다"는 답을 모른다는 말이 아니라 개념 설명이다.
    // 모르는 대상이 개념 이름이 아닌 일반 명사일 때만 인정한다.
    private static final String UNKNOWN_DETAIL =
            "(?:(?:내부|세부|상세|구체적인|실제|이전|다른|서로의|서버의|클라이언트의|객체의)\\s+)*"
            + "(?:구현|요청|상태|구조|정보|존재|타입|동작|과정|위치|주소)(?:을|를)\\s+";
    private static final Pattern EXPLAINED_IGNORANCE = Pattern.compile(
            "(?:(?<=[은는이가로면서,]\\s)|^)" + UNKNOWN_DETAIL + "몰라도"
            + "|(?:서버|클라이언트|호출자|사용자|객체|모듈|컴포넌트|프로세스|스레드)(?:은|는|이|가)\\s+" + UNKNOWN_DETAIL
            + "(?:모른다|모릅니다|몰라요|모르지만)$");
    // 학습 사실은 개념의 동작을 설명하지 않는다. 다른 문장의 근거는 유지한다.
    private static final Pattern STUDY_ONLY = Pattern.compile(
            "(?:공부|복습|암기|나열|언급|외우기|(?:에\\s*대해(?:서)?|관련해서)\\s*(?:정리|조사|검색|학습))"
            + "(?:를?\\s*(?:했다|했습니다|했어요|한다|합니다|함|완료|중이다))$"
            + "|(?:배웠|외웠|들어봤|들어보았|알아봤)(?:다|습니다|어요)$"
            // 데이터를 읽는 동작은 설명이다. 그 밖의 '읽었다'는 학습 소감으로 본다.
            + "|(?:에\\s*대(?:해|한)|관련).*읽었(?:다|습니다|어요)$"
            + "|(?<!(?:값|데이터|행|레코드|결과|버전|스냅샷)(?:만|을|를|도)\\s"
            + "(?:(?:다시|또|그대로|두\\s번|여러\\s번)\\s)?)읽었(?:다|습니다|어요)$");
    private static final Pattern EMPTY_DESCRIPTION = Pattern.compile(
            "(?:은|는|이|가|을|를|과|와|도|및|모두|다|정말|매우|서로|중요한|필수적인|기본적인|핵심|기술|용어|개념|키워드|에대해|에대해서){0,24}"
            + "(?:중요하다|중요합니다|필요하다|필수다|이다|입니다|알고있다|알고있습니다|학습했다|학습했습니다)");
    private static final Pattern NO_INTERFERENCE = Pattern.compile(
            "(?:영향을?미치|간섭하)지않(?:아야|게|도록|는다|습니다)");

    private record Claim(String text, String compact, boolean negative, String context, String heading) {
        boolean mentions(GradingKeyword keyword) {
            return keyword.matches(text, compact);
        }
        boolean introducedBy(GradingKeyword keyword) {
            return !heading.isEmpty() && keyword.matches(heading, heading.replaceAll("\\s+", ""));
        }

        boolean sameValue(Claim other) {
            return other.structured() && negative == other.negative && context.equals(other.context)
                    && text.replaceAll("\\D+", " ").strip().equals(other.text.replaceAll("\\D+", " ").strip());
        }

        boolean structured() {
            return !heading.isEmpty() || text.contains(":") || text.contains("|");
        }
    }

    // "처리하지 않은 항목 중 X를 선택한다"에서 앞의 부정은 후보 집합에만 걸린다.
    // 뒤 절의 부정·철회·모순 검사는 그대로 적용한다.
    private static final Pattern NEGATED_SET = Pattern.compile(
            "지\\s*(?:않|못)(?:은|는|한)\\s+[가-힣A-Za-z]{1,16}\\s+(?:중|가운데)(?:에서|에)?\\s+");

    private final List<GradingRelation> relations;
    private final List<Claim> claims;
    private final List<Claim> reference;

    GradingEvidence(List<GradingKeyword> keywords, String model, String answer) {
        relations = GradingRelation.forRubric(keywords);
        var forms = keywords.stream().flatMap(keyword -> keyword.forms().stream())
                .map(form -> SEPARATORS.matcher(form.toLowerCase(Locale.ROOT)).replaceAll(""))
                .filter(form -> !form.isEmpty()).distinct()
                .sorted(Comparator.comparingInt(String::length).reversed()).toList();
        reference = parse(model, forms);
        String remainder = SEPARATORS.matcher(answer.toLowerCase(Locale.ROOT)).replaceAll("");
        for (String form : forms) remainder = remainder.replace(form, "");
        claims = remainder.isBlank() ? List.of() : parse(GradingRelation.expand(answer, keywords), forms);
    }

    boolean supports(GradingKeyword keyword) {
        var relevant = reference.stream().filter(ref -> ref.mentions(keyword) || ref.introducedBy(keyword)).toList();
        var order = GradingReplacementOrder.from(relevant.stream().filter(ref -> ref.introducedBy(keyword))
                .map(Claim::compact).toList());
        boolean supported = false;
        evidence:
        for (Claim claim : claims) {
            boolean direct = claim.mentions(keyword);
            if ((!direct && !claim.introducedBy(keyword)) || COPULA.matcher(claim.context).matches()
                    || (direct && EMPTY_DESCRIPTION.matcher(claim.context).matches())
                    || (claim.text.contains(",") && GENERIC_CONTEXT.matcher(claim.context).matches())) continue;
            if (direct) {
                for (var rule : relations) {
                    var result = rule.check(keyword, claim.text);
                    if (result == GradingRelation.Result.NONE) continue;
                    if (claim.negative || result == GradingRelation.Result.UNSUPPORTED_SUBJECT) continue evidence;
                    return false;
                }
            }
            if (direct && order != null) {
                var decision = order.check(claim.compact);
                if (decision == GradingReplacementOrder.Decision.CONTRADICTED) return false;
                if (decision == GradingReplacementOrder.Decision.SUPPORTED) {
                    supported = true;
                    continue;
                }
            }
            if (direct && claim.negative && NO_INTERFERENCE.matcher(claim.compact).find()
                    && !DENIAL.matcher(claim.text).find() && !DISAVOWAL.matcher(claim.text).find()
                    && relevant.stream().anyMatch(ref -> ref.negative && NO_INTERFERENCE.matcher(ref.compact).find())) {
                supported = true;
                continue;
            }
            if (direct && claim.negative && GradingRelation.deniesPlainHttp(keyword, claim.text)) continue;
            // "…하지 않는다는 주장은 틀렸다" reverses a negative assertion.
            // Do not let the positive sentence-ending fallback undo that reversal.
            if (direct && !claim.negative && NEGATIVE.matcher(claim.text).find()
                    && DENIAL.matcher(claim.text).find() && relevant.stream().anyMatch(Claim::negative)) return false;
            if (direct && relevant.stream().anyMatch(ref -> ref.negative && sameRelation(ref, claim))) {
                if (!claim.negative) return false;
                supported = true;
                continue;
            }
            // Never borrow a predicate from an unrelated sentence under a heading.
            // A short value or a table cell needs matching context for this specific concept.
            if (claim.structured() && claim.context.length() >= 2 && relevant.stream()
                    .anyMatch(claim::sameValue)) {
                supported = true;
                continue;
            }
            if (!direct) continue;
            // A nominal value like "기본값 있음" needs a matching value, not just an ending.
            if (claim.structured() && VALUE.matcher(claim.text).find()
                    && relevant.stream().anyMatch(Claim::structured)) continue;
            // A definition or table row may have no sentence ending. Require surrounding
            // content from the same reference clause, beyond the keyword itself.
            // A code comment documents the example. A short negative fragment
            // shared with the reference cannot on its own support or revoke credit.
            if (claim.text.startsWith("//") && claim.negative && !PREDICATE.matcher(claim.text).find()
                    && relevant.stream().anyMatch(ref -> ref.text.equals(claim.text))) continue;
            boolean grounded = claim.context.length() >= 3 && (KOREAN.matcher(claim.context).find()
                    || claim.text.matches(".*[{}=].*|.*[a-z]\\(.*\\).*") && claim.context.matches("[a-z]{5,}")) && relevant.stream()
                    .anyMatch(ref -> ref.negative == claim.negative && ref.context.contains(claim.context));
            if (grounded) supported = true;
            else if (claim.negative || relevant.stream().anyMatch(ref -> ref.negative
                    && positiveForm(ref.context).equals(claim.context))) return false;
            else if (PREDICATE.matcher(claim.text).find()) supported = true;
        }
        return supported || explainsPair(keyword);
    }

    private boolean explainsPair(GradingKeyword keyword) {
        var parts = GradingPhrase.components(keyword.name());
        if (parts.size() != 2) return false;
        // Bind only adjacent explanations. A later denial invalidates the pair.
        GradingKeyword previous = null;
        // Independently explained sections can have examples between their headings.
        var sections = new java.util.HashSet<GradingKeyword>();
        boolean pair = false;
        for (var claim : claims) {
            GradingKeyword current = null;
            for (var component : parts) {
                boolean direct = claim.mentions(component);
                if (!direct && !claim.introducedBy(component)) continue;
                boolean section = claim.introducedBy(component) && claim.context.length() >= 3
                        && reference.stream().anyMatch(ref -> ref.introducedBy(component) && claim.sameValue(ref));
                if (claim.negative && !section) return false;
                if (section) sections.add(component);
                String term = component.name().replace(" ", "").toLowerCase(Locale.ROOT);
                boolean explained = direct && PREDICATE.matcher(claim.text).find()
                        && !COPULA.matcher(context(claim.text, List.of(term))).matches();
                boolean grounded = claim.structured() && claim.context.length() >= 3 && reference.stream()
                        .anyMatch(ref -> (ref.mentions(component) || ref.introducedBy(component)) && claim.sameValue(ref));
                if (!explained && !grounded) continue;
                if (previous != null && !previous.equals(component)) pair = true;
                current = component;
            }
            previous = current;
        }
        return pair || sections.containsAll(parts);
    }

    private static boolean sameRelation(Claim reference, Claim answer) {
        var expected = STATEMENT.matcher(reference.text);
        var actual = STATEMENT.matcher(answer.text);
        if (!expected.matches() || !actual.matches() || !expected.group(5).startsWith("하지")) return false;
        String modifiers = actual.group(2);
        return expected.group(1).equals(actual.group(1))
                && modifiers.endsWith(expected.group(2)) && !SCOPE.matcher(modifiers).find()
                && expected.group(3).equals(actual.group(3))
                && expected.group(4).equals(actual.group(4));
    }

    private static String positiveForm(String context) {
        return context.replaceFirst("하지않는다$", "한다").replaceFirst("아니다$", "이다");
    }

    private static List<String> clauses(String sentence) {
        var parts = new ArrayList<String>();
        for (String part : CONTRAST.split(sentence)) {
            var candidates = NEGATED_SET.matcher(part);
            int start = 0;
            while (candidates.find()) {
                parts.add(part.substring(start, candidates.end()));
                start = candidates.end();
            }
            parts.add(part.substring(start));
        }
        return parts;
    }

    private static List<Claim> parse(String text, List<String> forms) {
        var result = new ArrayList<Claim>();
        String heading = "";
        boolean section = false;
        StringBuilder snippet = null;
        String codeLabel = "";
        int previous = 0;
        var lines = text.lines().iterator();
        while (lines.hasNext()) {
            String line = lines.next();
            String plain = line.replace("**", "").replace('×', '*').replace("`", "").strip().toLowerCase(Locale.ROOT);
            if (line.strip().startsWith("```")) {
                // Preserve normal claim parsing within blocks (including diagrams).
                // A heading can additionally be supported by the same literal code example.
                if (snippet == null) {
                    snippet = new StringBuilder();
                    codeLabel = heading;
                } else {
                    if (!codeLabel.isBlank() && snippet.length() >= 12
                            && context(snippet.toString().toLowerCase(Locale.ROOT), forms).length() >= 3) {
                        result.add(new Claim("", "", false, snippet.toString(), codeLabel));
                    }
                    snippet = null;
                }
                heading = "";
                section = false;
                continue;
            }
            if (plain.isEmpty() || DIVIDER.matcher(plain).matches()) continue;
            if (snippet != null) {
                if (plain.startsWith("//") || plain.startsWith("#")) {
                    if (snippet.isEmpty() && !codeLabel.isBlank()) codeLabel += "\n" + plain;
                } else snippet.append(line.strip()).append('\n');
            } else if (plain.matches("^#{1,6}\\s+.*")) {
                heading = plain.replaceFirst("^#{1,6}\\s+", "");
                section = true;
                continue;
            }
            if (line.strip().matches("\\*\\*[^*]+\\*\\*")) {
                heading = (section ? heading + "\n" : "") + LIST_MARKER.matcher(plain).replaceFirst("");
                section = false;
                continue;
            }
            section = false;
            plain = LIST_MARKER.matcher(plain).replaceFirst("");
            if (plain.contains("|")) plain = DECIMAL.matcher(plain).replaceAll(" ");
            String prefix = heading;
            heading = "";
            if (plain.startsWith("#")) prefix = "";
            var sentences = SENTENCE.matcher(plain);
            while (sentences.find()) {
                String sentence = sentences.group().strip();
                if (sentence.isEmpty()) continue;
                String label = prefix;
                prefix = "";
                if (RETRACTION.matcher(sentence).find()
                        || (REVERSAL.matcher(sentence).find() && DENIAL.matcher(sentence).find())) {
                    result.subList(previous, result.size()).clear();
                    continue;
                }
                previous = result.size();
                for (String part : clauses(sentence)) {
                    String clause = part.strip();
                    if (clause.isEmpty() || MENTION_ONLY.matcher(EXPLAINED_IGNORANCE.matcher(clause).replaceAll("")).find()
                            || STUDY_ONLY.matcher(clause).find()
                            || (isTermList(clause) && !clause.contains(":"))) continue;
                    var denial = DENIAL.matcher(clause);
                    boolean rebuttal = denial.find();
                    String assertion = rebuttal ? clause.substring(0, denial.start()) : clause;
                    boolean negative = clause.matches(".*\\b(?:not|never|without)\\b.*") || NEGATED_END.matcher(assertion).find()
                            || DISAVOWAL.matcher(assertion).find() || NEGATIVE.matcher(assertion).find();
                    String compact = clause.replaceAll("\\s+", "");
                    result.add(new Claim(clause, compact, negative != rebuttal, context(clause, forms), label));
                    label = "";
                }
            }
            if (plain.endsWith(":") || plain.endsWith("?")
                    || forms.contains(SEPARATORS.matcher(plain).replaceAll(""))) {
                heading = plain;
            }
        }
        return result;
    }

    private static String context(String clause, List<String> forms) {
        String rest = SEPARATORS.matcher(clause).replaceAll(" ").strip();
        rest = FILLER.matcher(rest).replaceAll("").replace(" ", "");
        for (String form : forms) rest = rest.replace(form, "");
        return rest.replace("않습니다", "않는다");
    }
}
