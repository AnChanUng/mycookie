package com.csstudy.backend.practice;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.function.UnaryOperator;

final class SpringWrittenGrader {
    record Criterion(String label, String example, List<Pattern> terms, Pattern reject,
                     List<List<Pattern>> alternatives, Pattern contradiction, Pattern followUpContradiction,
                     boolean affirmative, String hint, List<Pattern> reviewSignals) {
        private boolean matchesClaim(String text) {
            return matches(terms, text) || alternatives.stream().anyMatch(group -> matches(group, text));
        }

        private static boolean asserts(Pattern pattern, String text) {
            var claimed = pattern.matcher(text);
            while (claimed.find()) {
                // "...가능하다는 주장은 틀렸다" rebuts the contradicting claim instead of making it.
                if (!REBUTTED.matcher(text.substring(claimed.end())).find()) return true;
            }
            return false;
        }

        boolean conflicts(Passage passage) {
            String text = passage.normalized;
            if (asserts(contradiction, text)) return true;
            // A demonstrative can reverse the immediately preceding claim, not an arbitrary earlier one.
            // A sentence joined with its predecessor counts too, so a rebuttal can cancel joined evidence.
            if (asserts(followUpContradiction, text) && passage.previous.stream()
                    .anyMatch(previous -> supports(previous) && !isTermList(previous))) return true;
            if (affirmative) {
                for (String clause : CONTRAST.split(text)) {
                    if (NEGATED_END.matcher(clause).find() && matchesClaim(clause)) return true;
                    // Only negate the claim in the sub-clause right before the disavowal.
                    var denial = DISAVOWAL.matcher(clause);
                    while (denial.find()) {
                        if (matchesClaim(negatedPart(clause.substring(0, denial.start())))) return true;
                    }
                }
            }
            var denial = DENIAL.matcher(text);
            while (denial.find()) {
                String denied = deniedPart(text, denial.start());
                // Refuting the opposite claim must not cancel independent evidence.
                if (!contradiction.matcher(denied).find() && supports(denied)) return true;
            }
            return false;
        }

        // "X라는 설명은 틀렸다" denies only X, not an earlier sentence joined for context.
        private static String deniedPart(String text, int start) {
            String prefix = text.substring(0, start);
            var quoted = QUOTED.matcher(prefix);
            if (!quoted.find()) return text;
            String claim = prefix.substring(0, quoted.start());
            return claim.substring(Math.max(claim.lastIndexOf(". "), claim.lastIndexOf("? ")) + 1);
        }

        boolean supports(String text) {
            if (!affirmative) {
                if (eligible(text)) return true;
                // Preserve an independent assertion before a different, disavowed claim.
                var contrast = CONTRAST.matcher(text);
                if (!contrast.find() || !DISAVOWAL.matcher(text.substring(contrast.end())).find()) return false;
                String later = text.substring(contrast.end());
                return !matchesClaim(later) && eligible(text.substring(0, contrast.start()));
            }
            for (String clause : CONTRAST.split(text)) {
                if (eligible(clause)) return true;
            }
            return false;
        }

        private boolean eligible(String text) {
            if (contradiction.matcher(text).find()) {
                var denial = DENIAL.matcher(text);
                if (denial.find()) {
                    // Drop only the refuted claim and still judge the clause after "...틀렸고".
                    var rest = NEXT_WORD.matcher(text).region(denial.end(), text.length());
                    return rest.lookingAt() && eligible(text.substring(rest.end()));
                }
            }
            return !reject.matcher(text).find() && matchesClaim(text);
        }

        private static String negatedPart(String prefix) {
            var breaks = CLAUSE_BREAK.matcher(prefix);
            int start = 0;
            while (breaks.find()) start = breaks.end();
            return prefix.substring(start);
        }

        private static boolean matches(List<Pattern> required, String text) {
            return !required.isEmpty() && required.stream().allMatch(term -> term.matcher(text).find());
        }
    }
    record Question(String id, String title, String prompt, String source, String url, String note, List<Criterion> criteria) {}
    record Item(String criterion, String evidence, String hint, String holdReason, boolean aiReviewed) {
        Item(String criterion, String evidence, String hint, String holdReason) {
            this(criterion, evidence, hint, holdReason, false);
        }
    }
    record Grade(int score, List<Item> items) {
        // Derived so older saved grades remain readable without a migration.
        @JsonProperty(access = JsonProperty.Access.READ_ONLY)
        public int getHeldCount() {
            return (int) items.stream().filter(i -> i.holdReason != null).count();
        }

        @JsonProperty(access = JsonProperty.Access.READ_ONLY)
        public String getConfidence() {
            return getHeldCount() == 0 ? "AUTO" : "REVIEW_REQUIRED";
        }
    }
    record Passage(String text, String normalized, boolean termList, List<String> previous) {
        Passage(String text, UnaryOperator<String> normalize, List<String> previous) {
            this(text, normalize.apply(text.toLowerCase(Locale.ROOT)), previous);
        }

        private Passage(String text, String normalized, List<String> previous) {
            this(text, normalized, isTermList(normalized), previous);
        }
    }
    // Unit-normalized character bigrams, shared by the in-memory and pgvector experiments.
    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]");

    static double[] vector(String text) {
        String compact = NON_WORD.matcher(text.toLowerCase(Locale.ROOT)).replaceAll("");
        double[] result = new double[256];
        for (int i = 1; i < compact.length(); i++) {
            result[(31 * compact.charAt(i - 1) + compact.charAt(i)) % result.length]++;
        }
        double norm = Math.sqrt(Arrays.stream(result).map(x -> x * x).sum());
        if (norm > 0) Arrays.setAll(result, i -> result[i] / norm);
        return result;
    }

    static double similarity(double[] a, double[] b) {
        double score = 0;
        for (int i = 0; i < a.length; i++) score += a[i] * b[i];
        return score;
    }

    private static boolean isTermList(String passage) {
        if (passage.indexOf(',') < 0 && passage.indexOf('，') < 0) return false;
        String[] fragments = passage.split("[,，]");
        if (fragments.length < 3) return false;
        int isolated = 0;
        for (String fragment : fragments) {
            String part = fragment.strip();
            if (part.split("\\s+").length > 2) return false;
            if (!part.isEmpty() && !part.contains(" ")) isolated++;
        }
        // A sentence ending on the last token doesn't connect isolated keywords.
        return isolated >= 3 || !passage.matches(".*(다|요|함|음|니다)$");
    }

    private static final Pattern SENTENCE = Pattern.compile("[^!?。\\n;.]++(?:\\.(?=[a-zA-Z])[^!?。\\n;.]++)*");
    private static final Pattern CONTRAST = Pattern.compile("(?<=지만|는데|않고),?\\s+|,?\\s+(?:하지만|그러나|반면)\\s+");
    // Opt in only for claims that require an affirmative predicate.
    private static final Pattern DISAVOWAL = Pattern.compile(
        "(?:는|인|된|한)\\s*(?:게|것이|건|것은)\\s*(?:아니|아닙|아닌)(?!지 않)");
    // Connectives such as "찾되" or "하며" start a new sub-clause inside one sentence.
    private static final Pattern CLAUSE_BREAK = Pattern.compile("(?:되|며|면서)\\s+");
    private static final Pattern NEGATED_END =Pattern.compile(
        "(?:지\\s*(?:않|못)|필요(?:가)?\\s*없|아니(?:다|에요|었|라고|라)|아닙)"
            + "(?:는다|는다고|지만|는데|고|았다|습니다|합니다|다|어요|아요|음|니다|한다|하다|해요)?$");
    private static final Pattern DENIAL = Pattern.compile(
        "(?:틀렸|틀리(?!지\\s*않)|오해(?!(?:를|을)\\s*(?:줄|막|없애|피하|방지|해소|풀))"
            + "|사실이 아니|잘못됐|잘못된 설명|거짓|동의하지 않|불가능한 방법|(?:방법|것)은 불가능)");
    // "정정할 내용은 없다" keeps the earlier sentences.
    private static final Pattern RETRACTION = Pattern.compile(
        "^(?:(?:방금|앞|이전|위).{0,15})?(?:취소|철회|정정)(?!\\S*\\s*(?:내용|것|부분|점)(?:은|이|는)?\\s*없)");
    private static final Pattern QUOTED = Pattern.compile(
        "(?:다|라)고?\\s*(?:하)?는\\s*(?:주장|설명|말|생각|이야기|견해)?\\s*(?:은|는|이|가|도)?\\s*$");
    private static final Pattern REBUTTED = Pattern.compile(
        "^\\S{0,3}는\\s*(?:(?:주장|설명|말|생각|이야기|견해)\\S*\\s*(?:틀렸|틀리다|틀립|잘못|거짓|사실이 아니)"
            // "...준다는 것은 아니다"처럼 바로 뒤에서 그 주장을 부정하면 주장한 것으로 보지 않는다
            + "|(?:게|것은|것이|건)\\s*(?:아니|아닙))");
    private static final Pattern NEXT_WORD = Pattern.compile("\\S*\\s+");
    private static final Pattern CONTINUATION = Pattern.compile(
        "^(?:이때|그때|그 안에서 (?:같은|동일한) |이 방법|그 결과|그 객체|이 필드|그 값|그러면|그러므로|받는 대상|이것|이 과정|빠뜨리면|빠지면|(?:그|이) (?:자리|인자|인수|매개변수|부분))");

    private static List<Passage> passages(String answer, UnaryOperator<String> normalize) {
        var result = new ArrayList<Passage>();
        var matcher = SENTENCE.matcher(answer);
        int previousStart = -1;
        int previousSize = 0;
        while (matcher.find()) {
            String text = matcher.group().strip();
            if (text.isEmpty()) continue;
            if (RETRACTION.matcher(text).find() && !result.isEmpty()) {
                result.subList(previousSize, result.size()).clear();
                previousStart = -1;
            }
            // The previous sentence alone and its joined passage can both be the evidence a rebuttal reverses.
            List<String> previous = previousStart < 0 ? List.of()
                : result.subList(previousSize, result.size()).stream().map(Passage::normalized).toList();
            previousSize = result.size();
            if (previousStart >= 0 && CONTINUATION.matcher(text).find()) {
                String joined = answer.substring(previousStart, matcher.end()).strip();
                result.add(new Passage(joined, normalize, List.of()));
            }
            result.add(new Passage(text, normalize, previous));
            previousStart = matcher.start();
        }
        return result;
    }

    // Most criteria have at most one candidate. Rank only when there is a choice.
    private static Passage bestEvidence(Criterion criterion, List<Passage> passages) {
        Passage best = null;
        double[] target = null;
        double bestScore = 0;
        for (Passage passage : passages) {
            if (passage.termList || !criterion.supports(passage.normalized)) continue;
            if (best == null) {
                best = passage;
                continue;
            }
            if (target == null) {
                target = vector(criterion.example);
                bestScore = similarity(target, vector(best.text));
            }
            double score = similarity(target, vector(passage.text));
            if (score > bestScore) {
                best = passage;
                bestScore = score;
            }
        }
        return best;
    }

    // A hold only removes an unsupported decision. It never awards a point.
    private static final Pattern REPLACEMENT = Pattern.compile("([는은란]) 대신");
    private static final Pattern REVERSAL = Pattern.compile(
        "(?:(?:호출할|요청할|분리할|조회할|받을) (?:필요|이유)(?:가|는)? 없|는 (?:것은|게|건) 잘못|[는은란] (?:것을? 포기|의견에 반대|말에 반대|이유가 없)|다가? (?:생각을 바|번복)"
        + "|(?:하|쓰|르|되|주|받|넣|으)면 안 (?:된|됩|돼)|(?:설명|주장|견해).{0,12}(?:무관|반대|잘못)"
        + "|(?:다고|라고|다는|라는).{0,20}(?:착각|생각을 바|잘못|동의하지|반대|무관))");
    private static final Pattern WITHDRAWAL = Pattern.compile(
        "^(?:이|그|방금|앞의|위의) ?(?:말|주장|설명|내용|결론|답).{0,10}(?:틀렸|착각|번복|취소|잘못)");

    private static String holdReason(Criterion c, Passage evidence, List<Passage> passages) {
        if (evidence != null) {
            var instead = REPLACEMENT.matcher(evidence.normalized);
            boolean replaced = instead.find() && c.supports(evidence.normalized.substring(0, instead.end(1)));
            if (replaced || REVERSAL.matcher(evidence.normalized).find() || passages.stream().anyMatch(p ->
                    p.previous.contains(evidence.normalized) && WITHDRAWAL.matcher(p.normalized).find())) {
                return "설명을 다시 부정하거나 다른 방법을 선택한 것 같아요. 최종 입장을 분명히 써 주세요.";
            }
        } else if (!c.reviewSignals.isEmpty()) {
            for (var p : passages) {
                if (!p.termList && !DENIAL.matcher(p.normalized).find() && !c.reject.matcher(p.normalized).find()
                        && Criterion.matches(c.reviewSignals, p.normalized)) {
                    return "관련 표현이 있지만 기준에서 묻는 관계를 확정하기 어려워요. 대상과 결과를 함께 써 주세요.";
                }
            }
        }
        return null;
    }

    static Grade grade(Question q, String answer) {
        return grade(q, answer, KoreanAnswerNormalizer::normalize);
    }

    static Grade grade(Question q, String answer, UnaryOperator<String> normalize) {
        List<Passage> passages = passages(answer, normalize);
        // Each rubric searches the answer for evidence. Keep the closest eligible passage.
        List<Item> items = q.criteria.stream().map(c -> {
            boolean conflict = passages.stream().anyMatch(c::conflicts);
            if (conflict) return new Item(c.label, null, c.hint, null);
            Passage evidence = bestEvidence(c, passages);
            String reason = holdReason(c, evidence, passages);
            if (reason != null) return new Item(c.label, null, c.hint, reason);
            return evidence == null ? new Item(c.label, null, c.hint, null) : new Item(c.label, evidence.text, null, null);
        }).toList();
        return new Grade((int) items.stream().filter(i -> i.evidence != null).count(), items);
    }
}
