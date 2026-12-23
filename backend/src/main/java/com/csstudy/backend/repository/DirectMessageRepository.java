package com.csstudy.backend.repository;
import com.csstudy.backend.entity.DirectMessage;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.*;
public interface DirectMessageRepository extends JpaRepository<DirectMessage, Long> {
    List<DirectMessage> findTop100ByThreadIdOrderByIdDesc(Long id);
    Optional<DirectMessage> findBySenderIdAndClientId(Long sender, String client);
    long countBySenderIdAndCreatedAtAfter(Long sender, Instant since);
    // 대화 목록용. 대화방 수와 상관없이 한 번씩만 조회한다
    @Query("select m from DirectMessage m where m.id in (select (select max(x.id) from DirectMessage x where x.threadId = t.id) from DirectThread t where t.id in :threads)")
    List<DirectMessage> findLastOf(@Param("threads") Collection<Long> threads);
    @Query("select m.threadId as threadId, count(m) as total from DirectMessage m where m.threadId in :threads and m.senderId <> :me and m.readAt is null group by m.threadId")
    List<Unread> countUnreadOf(@Param("threads") Collection<Long> threads, @Param("me") Long me);
    interface Unread { Long getThreadId(); long getTotal(); }
    long countByThreadIdAndSenderIdNotAndReadAtIsNull(Long thread, Long sender);
    @Modifying
    @Query("update DirectMessage m set m.readAt=:at where m.threadId=:thread and m.senderId<>:me and m.readAt is null and m.id<=:last")
    int markRead(@Param("thread") Long thread, @Param("me") Long me, @Param("last") Long last, @Param("at") Instant at);
}
