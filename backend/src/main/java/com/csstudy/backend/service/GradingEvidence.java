package com.csstudy.backend.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import static com.csstudy.backend.practice.WrittenClaims.*;

/** Only give credit for a term used in an explanation. This is not a factual correctness check. */
final class GradingEvidence {
    private static final Pattern KOREAN = Pattern.compile("[가-힣]");
    private static final Pattern REVERSAL = Pattern.compile(
            "^(?:이|그|위|앞의|방금)\\s*(?:설명|주장|말|내용|문장|것|답변|생각)");
    private static final Pattern NEGATIVE = Pattern.compile(
            "지\\s*(?:않|못)|아니(?:다|라|었)|아닙|필요(?:가)?\\s*없|(?:^|\\s)안\\s+");
    private static final Pattern PREDICATE = Pattern.compile(
            "[가-힣](?:다|요|함|됨|음|하며|지만|하는|되는|한다면|않고|해야|하여|되어|한다는)$"
            + "|(?i:\\b(?:is|are|does|allows|ensures|provides|uses|prevents|requires)\\b)");
    private static final Pattern FILLER = Pattern.compile(
            "(?:^|\\s)(?:장점|단점|이점|예시|비교|차이|먼저|첫째|반면|예를 들어|장단점)(?=\\s|$)");
    private static final Pattern SEPARATORS = Pattern.compile("[\\p{P}\\p{S}\\d\\s]+");
    private static final Pattern COPULA = Pattern.compile("^(?:이다|입니다|다|임|이에요|예요|이야)?$");

    private record Claim(String text, String compact, boolean negative, String context) {
        boolean mentions(GradingKeyword keyword) {
            return keyword.matches(text, compact);
        }
    }

    private final List<Claim> claims;
    private final List<Claim> reference;

    GradingEvidence(List<GradingKeyword> keywords, String model, String answer) {
        var forms = keywords.stream().flatMap(keyword -> keyword.forms().stream())
                .map(form -> SEPARATORS.matcher(form.toLowerCase(Locale.ROOT)).replaceAll(""))
                .filter(form -> !form.isEmpty()).distinct()
                .sorted(Comparator.comparingInt(String::length).reversed()).toList();
        reference = parse(model, forms);
        claims = parse(answer, forms);
    }

    boolean supports(GradingKeyword keyword) {
        var relevant = reference.stream().filter(ref -> ref.mentions(keyword)).toList();
        boolean supported = false;
        for (Claim claim : claims) {
            if (!claim.mentions(keyword) || COPULA.matcher(claim.context).matches()) continue;
            // A definition or table row may have no sentence ending. Require surrounding
            // content from the same reference clause, beyond the keyword itself.
            boolean grounded = claim.context.length() >= 3 && (KOREAN.matcher(claim.context).find()
                    || claim.text.matches(".*[{}=].*|.*[a-z]\\(.*\\).*") && claim.context.matches("[a-z]{5,}")) && relevant.stream()
                    .anyMatch(ref -> ref.negative == claim.negative && ref.context.contains(claim.context));
            if (grounded) supported = true;
            else if (claim.negative || relevant.stream().anyMatch(ref -> ref.negative
                    && positiveForm(ref.context).equals(claim.context))) return false;
            else if (PREDICATE.matcher(claim.text).find()) supported = true;
        }
        return supported;
    }

    private static String positiveForm(String context) {
        return context.replaceFirst("하지않는다$", "한다").replaceFirst("아니다$", "이다");
    }

    private static List<Claim> parse(String text, List<String> forms) {
        var result = new ArrayList<Claim>();
        // A heading ending with a colon can introduce the explanation on the next line.
        String plain = text.replace("*", "").replace("`", "").replaceAll(":\\h*\\R\\h*", ": ");
        var sentences = SENTENCE.matcher(plain);
        int previous = 0;
        while (sentences.find()) {
            String sentence = sentences.group().strip().toLowerCase(Locale.ROOT);
            if (sentence.isEmpty()) continue;
            if (RETRACTION.matcher(sentence).find()
                    || (REVERSAL.matcher(sentence).find() && DENIAL.matcher(sentence).find())) {
                result.subList(previous, result.size()).clear();
                continue;
            }
            previous = result.size();
            for (String part : CONTRAST.split(sentence)) {
                String clause = part.strip();
                if (clause.isEmpty() || (isTermList(clause) && !clause.contains(":"))) continue;
                var denial = DENIAL.matcher(clause);
                boolean rebuttal = denial.find();
                String assertion = rebuttal ? clause.substring(0, denial.start()) : clause;
                boolean negative = NEGATED_END.matcher(assertion).find()
                        || DISAVOWAL.matcher(assertion).find() || NEGATIVE.matcher(assertion).find();
                String compact = clause.replaceAll("\\s+", "");
                result.add(new Claim(clause, compact, negative != rebuttal, context(clause, forms)));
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
