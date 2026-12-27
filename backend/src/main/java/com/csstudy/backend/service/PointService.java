package com.csstudy.backend.service;

import com.csstudy.backend.entity.CookieTreeRun;
import com.csstudy.backend.repository.CookieTreeRunRepository;
import com.csstudy.backend.entity.Notification;
import com.csstudy.backend.entity.PointAccount;
import com.csstudy.backend.entity.PointHistory;
import com.csstudy.backend.entity.User;
import com.csstudy.backend.entity.UserItem;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.csstudy.backend.repository.PointAccountRepository;
import com.csstudy.backend.repository.PointHistoryRepository;
import com.csstudy.backend.repository.UserItemRepository;
import com.csstudy.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

// 포인트: 출석 · 문제 풀이 · 승급으로 모으고, 상점에서 꾸미기 아이템을 산다.
// 지급은 "어디까지 줬는지"(PointAccount)를 기준으로 늘어난 만큼만 준다. 그래서 이미 많이 풀었거나 승급한 계정은
// 처음 포인트를 열어 볼 때 지금까지의 풀이 · 승급 몫을 한 번에 받는다
@Service
@RequiredArgsConstructor
public class PointService {

    static final ZoneId KST = ZoneId.of("Asia/Seoul");

    // 지급 기준(화면 PointShopPage의 안내와 같은 값)
    public static final long SOLVED_POINT = 1;          // 새로 푼 문제 1개
    public static final long ATTEND_POINT = 10;         // 하루 출석
    public static final long STREAK_BONUS = 50;         // 7일 연속 출석마다
    public static final int STREAK_DAYS = 7;
    // 등급 단계(Ⅴ→Ⅰ) 하나 오를 때, 그리고 새 등급(Ⅴ)에 들어설 때 더 주는 몫. 순서는 동 · 은 · 금 · 다이아 · 루비
    public static final long[] STEP_POINT = {20, 50, 100, 150, 300};
    public static final long[] TIER_BONUS = {0, 200, 400, 800, 1500};
    // 오늘의 퀘스트: 오늘 새로 푼 문제 수가 기준에 닿으면 자동으로 준다(문제 수, 포인트)
    public static final long[][] QUESTS = {{5, 20}, {15, 40}, {30, 80}};
    // 풀이 수는 브라우저가 알려 주는 값이라 서버가 하나하나 확인할 수 없다. 그래서 하루에 포인트로 인정하는 새 풀이 수를 정해 두고,
    // 넘는 몫은 버리지 않고 다음 날로 넘긴다(예전 기록이 많은 계정도 며칠에 걸쳐 모두 받는다). 승급 보상과 퀘스트도 인정한 풀이 수를 넘지 않는다
    public static final long DAILY_SOLVED_CAP = 100;

    static final int PACE_DAYS = 7; // 목표까지 걸릴 날을 셀 때 보는 최근 기간
    static final int HISTORY_PAGE = 30; // 내역 화면에서 한 번에 보여 주는 수

    // 상점 품목과 가격. 화면(data/profileOptions.js)과 같은 목록이다
    public static final Map<String, Long> SHOP;
    static {
        Map<String, Long> m = new LinkedHashMap<>();
        for (String a : List.of("🍩", "🍓", "🍒", "🧁", "🧸", "🐹", "🌸")) m.put("avatar:" + a, 300L);
        for (String a : List.of("🎀", "🐚", "🦋")) m.put("avatar:" + a, 500L);
        m.put("avatar:🌈", 700L);
        m.put("avatar:🦄", 700L);
        m.put("avatar:🦢", 1000L);
        m.put("avatar:👑", 1000L);
        m.put("avatar:🔮", 5000L);  // 레어
        m.put("avatar:🦚", 6000L);  // 레어
        m.put("avatar:🌌", 10000L); // 전설
        m.put("avatar:👽", 7000L);  // 레어
        m.put("avatar:🪐", 20000L); // 신화
        m.put("avatar:🌷", 10L); // 처음 모은 포인트로 바로 살 수 있는 맛보기 아이템
        m.put("theme:sakura", 800L);
        m.put("theme:ocean", 800L);
        m.put("theme:forest", 800L);
        m.put("theme:grape", 1200L);
        m.put("theme:ink", 1200L);
        m.put("theme:peach", 800L);
        m.put("theme:lavender", 800L);
        m.put("theme:rose", 1200L);
        m.put("theme:opal", 5000L);    // 레어
        m.put("theme:dawn", 6000L);    // 레어
        m.put("theme:nebula", 10000L); // 전설
        m.put("theme:moonlight", 12000L); // 전설
        m.put("theme:hologram", 15000L); // 전설
        m.put("theme:eclipse", 30000L);  // 신화
        m.put("frame:flame", 1800L);
        m.put("frame:rainbow", 2500L);
        m.put("frame:pastel", 1800L);
        m.put("frame:ribbon", 2000L);
        m.put("frame:heart", 2500L);
        m.put("frame:aurora", 5000L);   // 레어
        m.put("frame:petal", 6000L);    // 레어
        m.put("frame:snow", 7000L);     // 레어
        m.put("frame:galaxy", 10000L);  // 전설
        m.put("frame:moon", 12000L);    // 전설
        m.put("frame:thunder", 15000L);   // 전설
        m.put("frame:blackhole", 20000L); // 신화
        m.put("frame:phoenix", 30000L);   // 신화
        SHOP = Collections.unmodifiableMap(m);
    }
    // 상점에서 내린 품목. 더는 팔지 않지만 이미 산 사람은 계속 쓴다
    public static final java.util.Set<String> RETIRED = java.util.Set.of("avatar:🧠", "avatar:🐲", "avatar:💎", "avatar:🐉");

    public record Item(String key, long price) {}
    public record Entry(long amount, String reason, String memo, Instant at) {}
    // 내역 화면 한 줄. 산 아이템은 memo에 품목 키("theme:opal")를 담고, 이름은 화면이 붙인다
    public record HistoryEntry(Long id, long amount, String reason, String memo, Instant at) {}
    // next: 이어서 볼 때 before로 보낼 번호. 더 없으면 null
    public record History(long balance, List<HistoryEntry> entries, Long next) {}
    public record Quest(long count, long point, boolean done) {}
    // daysLeft: 최근 PACE_DAYS일처럼 모을 때 걸리는 날. 이미 다 모았거나 최근에 모은 포인트가 없으면 null
    public record Goal(String key, long price, Long daysLeft) {}
    // pendingSolved: 하루 인정 수를 넘어 다음 날로 넘어간 풀이 수. dailySolvedCap: 하루에 포인트로 인정하는 새 풀이 수
    public record Summary(long balance, int streak, boolean attendedToday, List<String> owned,
                          List<Entry> history, List<Item> shop, long todaySolved, List<Quest> quests,
                          long pendingSolved, long dailySolvedCap, Goal goal) {}
    // 정산 결과. 오늘 퀘스트에 센 풀이 수와 다음 날로 넘어간 풀이 수를 화면에 함께 보여 준다
    record Settled(PointAccount account, long todaySolved, long pendingSolved) {}
    // earned가 0이면 오늘 이미 출석한 것이다(화면이 접속할 때마다 불러도 하루 한 번만 준다)
    public record Attend(long earned, int streak, long balance, boolean already) {}

    private final CookieTreeRunRepository trees;
    private final CookieTreeSchedule treeSchedule;
    private final PointAccountRepository accounts;
    private final UserRepository users;
    private final PointHistoryRepository history;
    private final UserItemRepository items;
    private final MembershipService memberships;
    private final NotificationService notifications;

    // 등급 단계 0(동 쿠키 Ⅴ) ~ 24(루비 쿠키 Ⅰ)
    static int level(MembershipService.Membership m) { return m.tier().ordinal() * 5 + 5 - m.division(); }

    // 단계 하나에 주는 포인트(단계 1부터). 새 등급의 Ⅴ에 올라서면 등급 보너스를 더한다
    public static long levelReward(int level) {
        if (level <= 0 || level > 24) return 0;
        int tier = level / 5;
        return STEP_POINT[tier] + (level % 5 == 0 ? TIER_BONUS[tier] : 0);
    }

    static LocalDate today() { return LocalDate.now(KST); }

    @Transactional
    public Summary summary(User user) {
        return view(user.getId(), settle(user));
    }

    @Transactional
    public Attend attend(User user) {
        PointAccount account = settle(user).account();
        LocalDate today = today();
        if (today.equals(account.getLastAttendDate())) return new Attend(0, account.getAttendStreak(), account.getBalance(), true);
        int streak = today.minusDays(1).equals(account.getLastAttendDate()) ? account.getAttendStreak() + 1 : 1;
        long earned = ATTEND_POINT;
        String memo = "출석 " + streak + "일째";
        if (streak % STREAK_DAYS == 0) { earned += STREAK_BONUS; memo += ", 연속 출석 보너스"; }
        account.setLastAttendDate(today);
        account.setAttendStreak(streak);
        credit(account, earned, PointHistory.Reason.ATTEND, memo);
        return new Attend(earned, streak, account.getBalance(), false);
    }

    public record TreeProgress(UUID id, int completed) {}
    public record TreeReward(long earned, long balance, boolean already) {}

    private CookieTreeRun lockedTree(UUID id) {
        if (id == null) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        return trees.findForUpdate(id).orElseThrow(() ->
                new CookieException(CookieErrorCode.CONFLICT, "트리 기록을 찾지 못했어요. 첫 쿠키부터 다시 열어 주세요."));
    }

    @Transactional
    public TreeProgress practiceCookie(UUID id, int day) {
        if (day < 1 || day > treeSchedule.openCount())
            throw new CookieException(CookieErrorCode.INVALID_REQUEST, "아직 열리지 않은 쿠키예요.");
        CookieTreeRun run = id == null ? new CookieTreeRun() : lockedTree(id);
        if (day > run.getCompleted() + 1)
            throw new CookieException(CookieErrorCode.CONFLICT, "맨 아래 쿠키부터 차례로 완성해 주세요.");
        if (day == run.getCompleted() + 1) {
            run.setCompleted(day);
            trees.save(run);
        }
        return new TreeProgress(run.getId(), run.getCompleted());
    }

    @Transactional
    public TreeReward rewardTree(User user, UUID id) {
        if (treeSchedule.openCount() < CookieTreeSchedule.TOTAL)
            throw new CookieException(CookieErrorCode.CONFLICT, "12월 28일부터 받을 수 있어요.");
        // 계정과 트리를 항상 같은 순서로 잠근다. 두 브라우저에서 동시에 요청해도 한 번만 적립한다.
        PointAccount account = lock(user.getId());
        if (trees.existsByRewardedUserId(user.getId()))
            return new TreeReward(0, account.getBalance(), true);
        if (treeSchedule.ended())
            throw new CookieException(CookieErrorCode.CONFLICT, "쿠키 트리 보상 기간이 끝났어요.");
        CookieTreeRun run = lockedTree(id);
        if (run.getCompleted() != CookieTreeSchedule.TOTAL)
            throw new CookieException(CookieErrorCode.CONFLICT, "쿠키를 일곱 개 모두 완성해 주세요.");
        if (run.getRewardedUserId() != null)
            throw new CookieException(CookieErrorCode.CONFLICT, "이 트리의 보상은 이미 지급됐어요.");
        run.setRewardedUserId(user.getId());
        long reward = 700L;
        credit(account, reward, PointHistory.Reason.QUEST, "연말 면접 쿠키 트리 완성");
        return new TreeReward(reward, account.getBalance(), false);
    }

    @Transactional
    public Summary buy(User user, String itemKey) {
        Long price = itemKey == null ? null : SHOP.get(itemKey);
        if (price == null) throw new CookieException(CookieErrorCode.POINT_ITEM_UNKNOWN);
        Settled settled = settle(user);
        PointAccount account = settled.account();
        if (items.existsByUserIdAndItemKey(user.getId(), itemKey)) throw new CookieException(CookieErrorCode.POINT_ITEM_OWNED);
        if (account.getBalance() < price) throw new CookieException(CookieErrorCode.POINT_NOT_ENOUGH);
        items.save(UserItem.builder().userId(user.getId()).itemKey(itemKey).price(price).createdAt(Instant.now()).build());
        if (itemKey.equals(account.getGoalItem())) account.setGoalItem(null);
        credit(account, -price, PointHistory.Reason.PURCHASE, itemKey);
        return view(user.getId(), settled);
    }

    // 목표 아이템을 정하거나(다른 것이 있으면 바꾼다) 비운다(itemKey가 null)
    @Transactional
    public Summary goal(User user, String itemKey) {
        if (itemKey != null && !SHOP.containsKey(itemKey)) throw new CookieException(CookieErrorCode.POINT_ITEM_UNKNOWN);
        Settled settled = settle(user);
        if (itemKey != null && items.existsByUserIdAndItemKey(user.getId(), itemKey)) throw new CookieException(CookieErrorCode.POINT_ITEM_OWNED);
        settled.account().setGoalItem(itemKey);
        accounts.save(settled.account());
        return view(user.getId(), settled);
    }

    // 포인트 내역을 최근 것부터 HISTORY_PAGE개씩. 쪽 번호 대신 마지막 번호로 이어 보므로 그사이 새 내역이 쌓여도 겹치거나 빠지지 않는다
    @Transactional(readOnly = true)
    public History history(User user, Long before, String type) {
        int sign = switch (type == null ? "all" : type) {
            case "all" -> 0;
            case "earned" -> 1;
            case "spent" -> -1;
            default -> throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        };
        List<PointHistory> rows = history.page(user.getId(), before == null ? Long.MAX_VALUE : before, sign, PageRequest.of(0, HISTORY_PAGE + 1));
        boolean more = rows.size() > HISTORY_PAGE;
        List<HistoryEntry> entries = rows.stream().limit(HISTORY_PAGE)
                .map(h -> new HistoryEntry(h.getId(), h.getAmount(), h.getReason().name(), h.getMemo(), h.getCreatedAt())).toList();
        long balance = accounts.findById(user.getId()).map(PointAccount::getBalance).orElse(0L);
        return new History(balance, entries, more ? entries.get(entries.size() - 1).id() : null);
    }

    // 문제 풀이 수가 새로 들어왔을 때(순위 기록) 바로 풀이 · 승급 · 퀘스트 포인트를 정산한다. 부른 쪽 트랜잭션에 같이 묶인다
    @Transactional
    public void refresh(User user) { settle(user); }

    @Transactional(readOnly = true)
    public Set<String> owned(Long userId) {
        Set<String> out = new TreeSet<>();
        items.findByUserId(userId).forEach(i -> out.add(i.getItemKey()));
        return out;
    }

    // 계정 줄을 잠그고, 지난번 지급 뒤로 늘어난 풀이 수와 등급 단계만큼 포인트를 준다. 풀이 수가 줄어도 이미 준 포인트는 그대로 둔다.
    // 새 풀이는 하루 DAILY_SOLVED_CAP개까지만 인정하고 나머지는 다음 날 이어서 준다
    Settled settle(User user) {
        PointAccount account = lock(user.getId());
        MembershipService.Membership m = memberships.membership(user);
        long solved = m.solvedCount();
        // 날짜가 바뀐 뒤 처음 정산할 때 오늘의 출발점을 지금 풀이 수로 잡는다. 그래서 지난 풀이나 소급 지급은 퀘스트에 들어가지 않는다
        LocalDate today = today();
        if (!today.equals(account.getQuestDate())) {
            account.setQuestDate(today);
            account.setQuestBase(solved);
            account.setQuestClaimed(0);
            account.setCreditedBase(account.getSolvedCredited());
        }
        if (account.getCreditedBase() == null) account.setCreditedBase(account.getSolvedCredited());
        long room = Math.max(0, DAILY_SOLVED_CAP - (account.getSolvedCredited() - account.getCreditedBase()));
        if (solved > account.getSolvedCredited() && room > 0) {
            long gained = Math.min(solved - account.getSolvedCredited(), room);
            account.setSolvedCredited(account.getSolvedCredited() + gained);
            credit(account, gained * SOLVED_POINT, PointHistory.Reason.SOLVED, "문제 풀이 " + gained + "개");
        }
        int level = creditedLevel(user, m, account.getSolvedCredited());
        if (level > account.getLevelCredited()) {
            long sum = 0;
            for (int l = account.getLevelCredited() + 1; l <= level; l++) sum += levelReward(l);
            account.setLevelCredited(level);
            credit(account, sum, PointHistory.Reason.TIER_UP, "승급, " + (m.tierName() == null ? m.tier().label() : m.tierName()));
        }
        // 퀘스트는 오늘 새로 푼 문제로 세되, 오늘 포인트로 인정한 풀이 수를 넘지 않는다
        long todaySolved = Math.min(todaySolved(account, solved), account.getSolvedCredited() - account.getCreditedBase());
        int claimed = account.getQuestClaimed() == null ? 0 : account.getQuestClaimed();
        for (int i = 0; i < QUESTS.length; i++) {
            if (todaySolved < QUESTS[i][0] || (claimed & (1 << i)) != 0) continue;
            claimed |= 1 << i;
            account.setQuestClaimed(claimed);
            credit(account, QUESTS[i][1], PointHistory.Reason.QUEST, "오늘의 퀘스트, " + QUESTS[i][0] + "문제 풀기");
            // 퀘스트마다 따로 알린다. 한 묶음으로 합치면 마지막 퀘스트의 포인트만 보인다
            notifications.send(user.getId(), Notification.Kind.QUEST, "quest:" + today + ":" + QUESTS[i][0], null, QUESTS[i][0] + ":" + QUESTS[i][1]);
        }
        return new Settled(account, todaySolved, Math.max(0, solved - account.getSolvedCredited()));
    }

    // 승급 보상을 줄 등급 단계. 풀이 수로 오른 등급은 포인트로 인정한 풀이 수까지만 보고, 승급 시험(서버 채점)으로 얻은 등급은 그대로 인정한다
    private int creditedLevel(User user, MembershipService.Membership m, long credited) {
        if (m.solvedCount() <= credited || NicknameService.testTier(user.getNickname()) != null) return level(m);
        return level(memberships.describe(MembershipService.baseTier(user), credited, "user:" + user.getId()));
    }

    private PointAccount lock(Long userId) {
        Optional<PointAccount> found = accounts.findForUpdate(userId);
        if (found.isPresent()) return found.get();
        // 첫 방문에는 잠글 포인트 행이 없다. 사용자 행을 잠근 뒤 다시 확인해 출석과 상점 조회가 겹쳐도 한 번만 만든다.
        users.findForUpdate(userId).orElseThrow(() -> new CookieException(CookieErrorCode.UNAUTHORIZED));
        return accounts.findForUpdate(userId).orElseGet(() -> {
            PointAccount created = new PointAccount();
            created.setUserId(userId);
            created.setUpdatedAt(Instant.now());
            return accounts.saveAndFlush(created);
        });
    }

    private void credit(PointAccount account, long amount, PointHistory.Reason reason, String memo) {
        if (amount == 0) return;
        long before = account.getBalance();
        account.setBalance(before + amount);
        account.setUpdatedAt(Instant.now());
        accounts.save(account);
        history.save(PointHistory.builder().userId(account.getUserId()).amount(amount).reason(reason).memo(memo).createdAt(Instant.now()).build());
        // 목표 아이템 값에 막 닿았을 때 한 번 알린다
        Long goal = account.getGoalItem() == null ? null : SHOP.get(account.getGoalItem());
        if (goal != null && before < goal && account.getBalance() >= goal)
            notifications.sendOnce(account.getUserId(), Notification.Kind.GOAL_READY, "goal:" + account.getGoalItem(), account.getGoalItem());
    }

    static long todaySolved(PointAccount account, long solved) {
        return Math.max(0, solved - (account.getQuestBase() == null ? solved : account.getQuestBase()));
    }

    private Summary view(Long userId, Settled settled) {
        PointAccount account = settled.account();
        List<Entry> recent = history.findTop30ByUserIdOrderByIdDesc(userId).stream()
                .map(h -> new Entry(h.getAmount(), h.getReason().name(), h.getMemo(), h.getCreatedAt())).toList();
        List<Item> shop = SHOP.entrySet().stream().map(e -> new Item(e.getKey(), e.getValue())).toList();
        int claimed = account.getQuestClaimed() == null ? 0 : account.getQuestClaimed();
        List<Quest> quests = new ArrayList<>();
        for (int i = 0; i < QUESTS.length; i++) quests.add(new Quest(QUESTS[i][0], QUESTS[i][1], (claimed & (1 << i)) != 0));
        return new Summary(account.getBalance(), account.getAttendStreak(), today().equals(account.getLastAttendDate()),
                List.copyOf(owned(userId)), recent, shop, settled.todaySolved(), quests, settled.pendingSolved(), DAILY_SOLVED_CAP, goalView(account));
    }

    private Goal goalView(PointAccount account) {
        // 목표로 정한 뒤 상점에서 내린 품목이면 보여 주지 않는다
        Long price = account.getGoalItem() == null ? null : SHOP.get(account.getGoalItem());
        if (price == null) return null;
        long left = price - account.getBalance();
        long earned = left <= 0 ? 0 : history.earnedSince(account.getUserId(), Instant.now().minus(Duration.ofDays(PACE_DAYS)));
        return new Goal(account.getGoalItem(), price, earned <= 0 ? null : (left * PACE_DAYS + earned - 1) / earned);
    }
}
