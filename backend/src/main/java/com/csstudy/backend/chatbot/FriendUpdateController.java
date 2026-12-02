package com.csstudy.backend.chatbot;

import com.csstudy.backend.entity.AccountRole.Role;
import com.csstudy.backend.service.RoleService;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/chatbot/friend-update")
@RequiredArgsConstructor
public class FriendUpdateController {
    private final RoleService roles;
    private final UpdateActivityRepository activity;
    private final ChatbotQuota quota;
    private final GeminiClient gemini;

    enum Depth { LIGHT, CANDID, DEEP }
    record Options(Integer days, Depth depth, String conversation, boolean consent) {}
    record Draft(String text, List<String> topics, List<String> exclusions) {}

    @PostMapping
    public ResponseEntity<Draft> generate(@RequestBody Options options, HttpServletRequest request) {
        long userId = roles.require(request, Role.OWNER).getId();
        if (options.conversation() != null) {
            return summarize(userId, options);
        }
        int days = options.days() == null ? 30 : options.days();
        if (days != 7 && days != 30 && days != 90) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }

        var now = Instant.now();
        var topics = activity.findTop100ByUser_IdAndAskedAtBetweenOrderByAskedAtDescIdDesc(
                userId, now.minus(days, ChronoUnit.DAYS), now).stream()
                .map(UpdateActivity::getTopic).distinct().limit(3).map(topic -> topic.label).toList();
        Depth depth = options.depth() == null ? Depth.LIGHT : options.depth();
        String text = topics.isEmpty() ? "" : writeDraft(depth, String.join(", ", topics));
        return privateDraft(text, topics,
                List.of("대화 원문과 AI 답변", "이름·연락처 등 식별정보", "건강·재정 등 민감한 사생활"));
    }

    private ResponseEntity<Draft> summarize(long userId, Options options) {
        String conversation = options.conversation();
        if (!options.consent() || conversation.length() > 12000 || conversation.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }

        String source = UpdatePrivacy.prepare(conversation);
        var exclusions = List.of("이름·연락처·계정 등 식별정보", "건강·재정 등 민감한 사생활",
                "AI가 제안한 내용과 확인되지 않은 추측");
        if (source.isBlank()) return privateDraft("", List.of(), exclusions);
        if (!gemini.configured()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        quota.initialize();
        quota.reserve("friend-update:" + userId, true);

        String text;
        try {
            var depth = options.depth() == null ? Depth.LIGHT : options.depth();
            text = gemini.summarizeUpdate(source, depth);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        } catch (Exception unavailable) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }

        if (UpdatePrivacy.containsPrivatePattern(text)) text = "";
        return privateDraft(text, List.of(), exclusions);
    }

    private ResponseEntity<Draft> privateDraft(String text, List<String> topics, List<String> exclusions) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Draft(text, topics, exclusions));
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void clear(HttpServletRequest request) {
        activity.deleteByUser_Id(roles.require(request, Role.OWNER).getId());
    }

    @Scheduled(cron = "0 25 4 * * *", zone = "Asia/Seoul")
    @Transactional
    public void expireActivity() {
        activity.deleteByAskedAtBefore(Instant.now().minus(90, ChronoUnit.DAYS));
    }

    private static String writeDraft(Depth depth, String topics) {
        return switch (depth) {
            case LIGHT -> "요즘 " + topics + " 쪽을 공부하고 있어. 너는 어떻게 지내?";
            case CANDID -> "요즘 " + topics + " 공부하면서 모르는 건 하나씩 질문해 보고 있어. "
                    + "이런 소소한 근황도 너한테 전하고 싶었어. 너 요즘 얘기도 듣고 싶어.";
            case DEEP -> "요즘 " + topics + " 쪽에서 궁금한 걸 하나씩 물어보며 공부하고 있어. "
                    + "대단한 소식이 없어도 이렇게 내가 시간을 쓰고 있는 일들을 너랑 나누고 싶더라. "
                    + "너도 요즘 마음 쓰고 있는 일이 있으면 편하게 들려줘.";
        };
    }
}
