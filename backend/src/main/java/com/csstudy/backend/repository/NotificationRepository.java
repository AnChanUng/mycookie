package com.csstudy.backend.repository;

import com.csstudy.backend.entity.Notification;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    @Query("select n from Notification n where n.userId = :userId and n.id < :before and n.kind in :kinds order by n.id desc")
    List<Notification> page(@Param("userId") Long userId, @Param("before") Long before,
                            @Param("kinds") Collection<Notification.Kind> kinds, Pageable page);

    List<Notification> findByUserIdAndGroupKeyAndReadAtIsNull(Long userId, String groupKey);

    boolean existsByUserIdAndGroupKey(Long userId, String groupKey);

    long countByUserIdAndReadAtIsNull(Long userId);

    @Modifying
    @Query("update Notification n set n.readAt = :now where n.userId = :userId and n.id = :id and n.readAt is null")
    int read(@Param("userId") Long userId, @Param("id") Long id, @Param("now") Instant now);

    // 화면이 본 데까지만 읽음으로 바꾼다. 그사이 새로 온 알림은 남는다
    @Modifying
    @Query("update Notification n set n.readAt = :now where n.userId = :userId and n.id <= :upTo and n.readAt is null")
    int readUpTo(@Param("userId") Long userId, @Param("upTo") Long upTo, @Param("now") Instant now);

    @Modifying
    @Query("update Notification n set n.readAt = :now where n.userId = :userId and n.groupKey = :groupKey and n.readAt is null")
    int readGroup(@Param("userId") Long userId, @Param("groupKey") String groupKey, @Param("now") Instant now);

    @Modifying
    @Query("delete from Notification n where n.userId = :userId and n.groupKey = :groupKey and n.kind = :kind and n.readAt is null")
    int deleteUnread(@Param("userId") Long userId, @Param("groupKey") String groupKey, @Param("kind") Notification.Kind kind);

    @Modifying
    @Query("delete from Notification n where n.userId = :userId and n.id = :id")
    int deleteOwn(@Param("userId") Long userId, @Param("id") Long id);

    @Modifying
    @Query("delete from Notification n where n.createdAt < :before")
    int deleteOlderThan(@Param("before") Instant before);
}
