package com.csstudy.backend.chatbot;

import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.security.ClientAddress;
import com.csstudy.backend.service.AuthService;
import com.csstudy.backend.service.RoleService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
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
    private final UpdateActivityRepository updateActivity;
    private final RoleService roles;
    record Question(String message, boolean rememberForUpdate){}
    private static final Pattern CITED_LINE = Pattern.compile("(.+?)\\s+\\[([1-9][0-9]?)\\]\\.?");
    private static final Pattern CITATION = Pattern.compile("\\[\\s*[0-9]+\\s*\\]");
    @GetMapping("/status")
    public Map<String,Object> status(){ return Map.of("enabled",index.enabled(),"hybridReady",index.complete(),"vectorStore",index.vectorStore()); }
    @PostMapping("/ask")
    public Map<String,Object> ask(@RequestBody Question body,HttpServletRequest req) throws Exception {
        if(!index.enabled()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        String q=body.message()==null?"":body.message().strip();
        if(q.isEmpty() || q.length()>500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var user=auth.currentUser(req);
        String actor=user.map(u->"user:"+u.getId()).orElse("guest:"+ChatbotIndex.hash(address.resolve(req)));
        quota.initialize();
        int remaining=quota.reserve(actor,user.isPresent());
        Map<String,Object> result = answer(q, remaining);
        if (body.rememberForUpdate() && roles.has(user, Role.OWNER)) {
            boolean saved = false;
            if ("ANSWERED".equals(result.get("status"))) {
                var topic = UpdateTopic.fromQuestion(q);
                try {
                    updateActivity.save(new UpdateActivity(user.get(), java.time.Instant.now(), topic));
                    saved = true;
                } catch (org.springframework.dao.DataAccessException unavailable) {
                    // Preserve the chat reply if the optional history write fails.
                }
            }
            result = new HashMap<>(result);
            result.put("updateActivitySaved", saved);
        }
        return result;
    }

    private Map<String,Object> answer(String q, int remaining) throws Exception {
        var suggestedGuide = index.suggestedGuide(q);
        if (suggestedGuide.isPresent()) {
            var guide = suggestedGuide.get();
            var source = Map.of("n", 1, "title", guide.title(), "url", guide.url(), "excerpt", guide.text());
            return Map.of("status", "ANSWERED", "answer", guide.text() + " [1]", "grounded", true,
                "sources", List.of(source), "remainingToday", remaining);
        }
        List<HybridIndex.Chunk> hits;
        try { hits=index.search(q,index.complete()); }
        catch(Exception unavailable){ hits=index.search(q,false); }
        hits=index.withPublicGuides(hits);
        GeminiClient.Reply reply;
        try { reply=gemini.answer(q,hits); stats.record(true); }
        catch(Exception unavailable){
            stats.record(false);
            return Map.of("status","UNAVAILABLE","answer","지금은 답변을 생성하기 어려워요. 잠시 뒤 다시 시도해 주세요.",
                "grounded",false,"sources",List.of(),"remainingToday",remaining);
        }
        if(reply.intent()==GeminiClient.Intent.OUT_OF_SCOPE || reply.intent()==GeminiClient.Intent.CLARIFY){
            return Map.of("status",reply.intent().name(),"answer",reply.answer(),
                "grounded",false,"sources",List.of(),"remainingToday",remaining);
        }
        String answer=reply.answer();
        if (reply.intent() == GeminiClient.Intent.SITE && answer.matches("GUIDE [1-9][0-9]?")) {
            int n = Integer.parseInt(answer.substring(6));
            if (n > hits.size()) return missingEvidence(remaining);
            var guide = hits.get(n-1);
            if (!guide.source().startsWith("guide/")) return missingEvidence(remaining);
            String guideText = guide.text().substring(guide.text().indexOf('\n')+1).strip();
            var source = Map.of("n", n, "title", guide.title(), "url", guide.url(), "excerpt", guideText);
            return Map.of("status","ANSWERED","answer",guideText+" ["+n+"]","grounded",true,
                "sources",List.of(source),"remainingToday",remaining);
        }
        if(reply.intent()==GeminiClient.Intent.CS && !CITATION.matcher(answer).find()){
            return Map.of("status","ANSWERED","answer",answer,"grounded",false,
                "sources",List.of(),"remainingToday",remaining);
        }
        var sources=new LinkedHashMap<Integer,Map<String,Object>>();
        for(String line:answer.lines().map(String::strip).filter(s->!s.isEmpty()).toList()){
            var citation=CITED_LINE.matcher(line);
            if(!citation.matches()) return missingEvidence(remaining);
            int n=Integer.parseInt(citation.group(2));
            if(n>hits.size()) return missingEvidence(remaining);
            var hit=hits.get(n-1);
            // Require the entire source line so dropping a condition or negation cannot pass.
            String quote=citation.group(1);
            if(hit.text().lines().map(String::strip).noneMatch(quote::equals)) return missingEvidence(remaining);
            sources.putIfAbsent(n,Map.of("n",n,"title",hit.title(),"url",hit.url(),"excerpt",hit.text()));
        }
        return Map.of("status","ANSWERED","answer",answer,"grounded",true,"sources",List.copyOf(sources.values()),"remainingToday",remaining);
    }

    private Map<String,Object> missingEvidence(int remaining){
        return Map.of("status","INSUFFICIENT_EVIDENCE","answer","공개 자료에서 답을 확인할 수 없어요. 사이트 기능이나 정책은 제보 메뉴로 문의해 주세요.",
            "grounded",false,"sources",List.of(),"remainingToday",remaining);
    }
}
