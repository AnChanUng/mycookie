package com.csstudy.backend.chatbot;

import com.csstudy.backend.search.SearchService;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.web.bind.annotation.*;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/chatbot")
@RequiredArgsConstructor
public class ChatbotController {
    private final ChatbotIndex index;
    private final ChatbotQuota quota;
    private final GeminiClient gemini;
    private final AuthService auth;
    private final ClientAddress address;
    private final ChatbotStats stats;
    private final SearchService search;
    private final EscalationClient escalation;
    // Per deployment: only public guide text, never the question, actor, quota or study context.
    private final Map<String, GuideAnswer> recentGuides = Collections.synchronizedMap(
        new LinkedHashMap<>(128, 0.75f, true) {
            @Override protected boolean removeEldestEntry(Map.Entry<String, GuideAnswer> eldest) {
                return size() > 256;
            }
        });
    private record GuideAnswer(int number, String title, String url, String text) {
        Map<String,Object> response(int remaining) {
            var source = Map.of("n", number, "title", title, "url", url, "excerpt", text);
            return Map.of("status","ANSWERED","answer",text+" ["+number+"]","grounded",true,
                "sources",List.of(source),"remainingToday",remaining);
        }
    }
    record StudyReference(String bank, String id) {}
    record Question(String message, StudyReference studyReference) {
        Question(String message) { this(message, null); }
    }
    private static final Pattern CITED_LINE = Pattern.compile("(.+?)\\s+\\[([1-9][0-9]?)\\]\\.?");
    private static final Pattern CITATION = Pattern.compile("(?m)\\s\\[[1-9][0-9]?\\]\\.?\\s*$");
    private static final String CODE_FENCE = "```";
    private static final java.util.regex.Pattern OPENING_FENCE = java.util.regex.Pattern.compile("[ \\t]*(`{3,})[^`]*");   // 목록 안 펜스는 더 들여써지므로 들여쓰기 칸 수를 묻지 않는다
    private static final java.util.regex.Pattern CLOSING_FENCE = java.util.regex.Pattern.compile("[ \\t]*(`{3,})\\s*");
    private static final Pattern LINE_CITATION = Pattern.compile("\\s+\\[[1-9][0-9]?\\](\\.?)\\s*$");
    @GetMapping("/status")
    public Map<String,Object> status(){ return Map.of("enabled",index.enabled(),"hybridReady",index.complete(),"vectorStore",index.vectorStore(),"escalation",escalation.configured(),"studyBanks",search.studyBanks()); }
    @PostMapping("/ask")
    public Map<String,Object> ask(@RequestBody Question body,HttpServletRequest req) throws Exception {
        if(!index.enabled()) throw new CookieException(CookieErrorCode.SERVICE_UNAVAILABLE);
        String q=body.message()==null?"":body.message().strip();
        if(q.isEmpty() || q.length()>500) throw new CookieException(CookieErrorCode.CHATBOT_QUESTION_INVALID);
        var reference = body.studyReference();
        var study = reference == null ? null : search.studyQuestion(reference.bank(), reference.id())
            .orElseThrow(() -> new CookieException(CookieErrorCode.CHATBOT_STUDY_NOT_FOUND));
        var savedGuide = index.suggestedGuide(q);
        String cacheKey = study == null && savedGuide.isEmpty() ? ChatbotIndex.hash(q) : null;
        var cached = cacheKey == null ? null : recentGuides.get(cacheKey);
        boolean savedExplanation = study != null && asksForExplanation(q);
        var user=auth.currentUser(req);
        String actor=user.map(u->"user:"+u.getId()).orElse("guest:"+ChatbotIndex.hash(address.resolve(req)));
        quota.initialize();
        int remaining = quota.reserve(actor, user.isPresent(), !savedExplanation && savedGuide.isEmpty() && cached == null);
        if (savedExplanation || savedGuide.isPresent() || cached != null) stats.record(ChatbotStats.Kind.SAVED);
        if (cached != null) return cached.response(remaining);
        if (savedExplanation) {
            var source = Map.of("n", 1, "title", "연습 문제 해설", "url",
                "/exam/" + reference.bank() + "?q=" + reference.id(), "excerpt", study.explanation());
            return Map.of("status", "ANSWERED", "answer", study.explanation(), "grounded", true,
                "sources", List.of(source), "remainingToday", remaining);
        }
        if (savedGuide.isPresent()) {
            var saved = savedGuide.get();
            return new GuideAnswer(1, saved.title(), saved.url(), saved.text()).response(remaining);
        }
        String query = study == null ? q : study.title() + " " + q;
        List<HybridIndex.Chunk> hits;
        try { hits=index.search(query,index.complete()); }
        catch(Exception unavailable){ hits=index.search(query,false); }
        hits=index.withPublicGuides(hits);
        GeminiClient.Reply reply;
        try { reply=study == null ? gemini.answer(q,hits) : gemini.answer(q,hits,study); }
        catch(Exception unavailable){
            stats.recordFailure(unavailable);
            return Map.of("status","UNAVAILABLE","answer","지금은 답변을 생성하기 어려워요. 잠시 뒤 다시 시도해 주세요.",
                "grounded",false,"sources",List.of(),"remainingToday",remaining);
        }
        Outcome first=judge(reply,hits,remaining,cacheKey);
        if(!first.weak() || !escalation.configured() || !quota.reserveEscalation()) return counted(first);
        // 약한 답(인용 검증 실패, 근거 부족)일 때만 상위 모델을 한 번 부른다. 그 답도 같은 검증을 통과해야 쓴다.
        try {
            var upper=study == null ? escalation.answer(q,hits,null) : escalation.answer(q,hits,study);
            Outcome second=judge(upper,hits,remaining,cacheKey);
            boolean used=!second.weak() && "ANSWERED".equals(second.response().get("status"));
            stats.recordEscalation(used);
            if(used) return counted(second);
        } catch(Exception unavailable){ stats.recordEscalation(false); }
        return counted(first);
    }

    /** 이용자에게 실제로 보내는 답만 센다 */
    private Map<String,Object> counted(Outcome outcome) {
        stats.record(switch ((String) outcome.response().get("status")) {
            case "ANSWERED" -> ChatbotStats.Kind.AI;
            case "INSUFFICIENT_EVIDENCE" -> ChatbotStats.Kind.NO_EVIDENCE;
            default -> ChatbotStats.Kind.REDIRECTED;
        });
        return outcome.response();
    }

    /** 모델의 답을 검증해 만든 응답. weak는 인용 검증에 실패했거나 근거가 부족해 상위 모델로 다시 시도할 만한 답 */
    private record Outcome(Map<String,Object> response, boolean weak) {
        static Outcome ok(Map<String,Object> response){ return new Outcome(response,false); }
        static Outcome weak(Map<String,Object> response){ return new Outcome(response,true); }
    }

    private Outcome judge(GeminiClient.Reply reply, List<HybridIndex.Chunk> hits, int remaining, String cacheKey){
        if(reply.intent()==GeminiClient.Intent.OUT_OF_SCOPE || reply.intent()==GeminiClient.Intent.CLARIFY){
            return Outcome.ok(Map.of("status",reply.intent().name(),"answer",reply.answer(),
                "grounded",false,"sources",List.of(),"remainingToday",remaining));
        }
        String answer=reply.answer();
        if (reply.intent() == GeminiClient.Intent.SITE && answer.matches("GUIDE [1-9][0-9]?")) {
            int n = Integer.parseInt(answer.substring(6));
            if (n > hits.size()) return Outcome.weak(missingEvidence(remaining));
            var guide = hits.get(n-1);
            if (!guide.source().startsWith("guide/")) return Outcome.weak(missingEvidence(remaining));
            String guideText = guide.text().substring(guide.text().indexOf('\n')+1).strip();
            var result = new GuideAnswer(n, guide.title(), guide.url(), guideText);
            if (cacheKey != null) recentGuides.put(cacheKey, result);
            return Outcome.ok(result.response(remaining));
        }
        if(reply.intent()==GeminiClient.Intent.CS && !CITATION.matcher(answer).find()){
            if(noEvidence(answer)) return Outcome.weak(csMissing(remaining));
            return Outcome.ok(Map.of("status","ANSWERED","answer",answer,"grounded",false,
                "sources",List.of(),"remainingToday",remaining));
        }
        var sources=new LinkedHashMap<Integer,Map<String,Object>>();
        boolean inCode=false;
        for(String line:answer.lines().map(String::strip).filter(s->!s.isEmpty()).toList()){
            // 코드 블록 구분선은 인용하지 않고, 블록 안의 줄은 번호 없이 자료 원문과 같은지만 본다.
            if(line.startsWith(CODE_FENCE)){ inCode=!inCode; continue; }
            var citation=CITED_LINE.matcher(line);
            if(inCode && !citation.matches()){
                int n=sourceLine(hits,line);
                if(n==0) return Outcome.weak(unverified(reply.intent(),answer,remaining));
                var hit=hits.get(n-1);
                sources.putIfAbsent(n,Map.of("n",n,"title",hit.title(),"url",hit.url(),"excerpt",hit.text()));
                continue;
            }
            if(!citation.matches()) return Outcome.weak(unverified(reply.intent(),answer,remaining));
            int n=Integer.parseInt(citation.group(2));
            if(n>hits.size()) return Outcome.weak(unverified(reply.intent(),answer,remaining));
            var hit=hits.get(n-1);
            // Require the entire source line so dropping a condition or negation cannot pass.
            String quote=citation.group(1);
            if(hit.text().lines().map(String::strip).noneMatch(quote::equals)) return Outcome.weak(unverified(reply.intent(),answer,remaining));
            sources.putIfAbsent(n,Map.of("n",n,"title",hit.title(),"url",hit.url(),"excerpt",hit.text()));
        }
        return Outcome.ok(Map.of("status","ANSWERED","answer",answer,"grounded",true,"sources",List.copyOf(sources.values()),"remainingToday",remaining));
    }

    private static int sourceLine(List<HybridIndex.Chunk> hits, String line) {
        for (int i = 0; i < hits.size(); i++)
            if (hits.get(i).text().lines().map(String::strip).anyMatch(line::equals)) return i + 1;
        return 0;
    }

    private static boolean asksForExplanation(String question) {
        return switch (question.replaceAll("[\\s.!?]+", "")) {
            case "이문제해설보여줘", "이문제해설보여주세요", "해설보여줘", "해설보여주세요" -> true;
            default -> false;
        };
    }

    // 개념 질문은 인용 줄이 자료 원문과 어긋나도 답을 버리지 않는다. 번호를 떼고 출처 없는 일반 설명으로 돌려준다.
    // 사이트 기능, 정책 답은 지금처럼 모든 줄이 자료와 맞아야만 내보낸다.
    private Map<String,Object> unverified(GeminiClient.Intent intent, String answer, int remaining){
        if(intent!=GeminiClient.Intent.CS) return missingEvidence(remaining);
        String plain=stripCitations(answer);
        if(plain.isEmpty() || noEvidence(plain)) return csMissing(remaining);
        return Map.of("status","ANSWERED","answer",plain,"grounded",false,"sources",List.of(),"remainingToday",remaining);
    }

    // 줄 끝 인용 번호([1])를 뗀다. 코드 블록(```) 안의 줄은 items [1] 같은 코드일 수 있어 그대로 둔다
    static String stripCitations(String answer){
        var out=new StringBuilder();
        int fence=0;   // 열린 코드 블록의 백틱 수(0이면 코드 밖)
        for(String line:answer.lines().toList()){
            // CommonMark 규칙: 여는 펜스는 백틱 3개 이상 뒤에 백틱 없는 언어 이름만 올 수 있고(```java),
            // 닫는 펜스는 여는 펜스 이상 길이의 백틱만 있는 줄이다. ```java``` 같은 인라인 코드는 펜스가 아니다
            var open=OPENING_FENCE.matcher(line);
            var close=CLOSING_FENCE.matcher(line);
            if(fence==0 && open.matches()) fence=open.group(1).length();
            else if(fence>0 && close.matches() && close.group(1).length()>=fence) fence=0;
            else if(fence==0) line=LINE_CITATION.matcher(line).replaceAll("$1");
            if(out.length()>0) out.append('\n');
            out.append(line);
        }
        return out.toString().strip();
    }

    private static boolean noEvidence(String answer){ return answer.replaceAll("[\\s.]","").equals("근거부족"); }

    // 개념 질문에는 제보 메뉴 안내가 맞지 않아 다른 문구를 쓴다
    private Map<String,Object> csMissing(int remaining){
        return Map.of("status","INSUFFICIENT_EVIDENCE","answer","자료에서 확실한 답을 찾지 못했어요. 궁금한 개념을 조금 더 구체적으로 적어 주세요.",
            "grounded",false,"sources",List.of(),"remainingToday",remaining);
    }

    private Map<String,Object> missingEvidence(int remaining){
        return Map.of("status","INSUFFICIENT_EVIDENCE","answer","공개 자료에서 답을 확인할 수 없어요. 사이트 기능이나 정책은 제보 메뉴로 문의해 주세요.",
            "grounded",false,"sources",List.of(),"remainingToday",remaining);
    }
}
