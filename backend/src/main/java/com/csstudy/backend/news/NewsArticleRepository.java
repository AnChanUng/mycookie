package com.csstudy.backend.news;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface NewsArticleRepository extends JpaRepository<NewsArticle, Long>, JpaSpecificationExecutor<NewsArticle> {

    boolean existsByUrlHash(String urlHash);

    Optional<NewsArticle> findByUrlHash(String urlHash);

    // 대표 이미지를 아직 찾아보지 않은 글(대표 이미지 칸을 만들기 전에 모은 글). 최근 글부터 조금씩 채운다
    boolean existsByImageCheckedIsNull();

    List<NewsArticle> findTop30ByImageCheckedIsNullOrderByPublishedAtDesc();

    // 새로 추가한 소스는 아직 글이 없으니 서버를 켤 때 한 번 바로 모은다
    boolean existsBySourceKey(String sourceKey);

    Page<NewsArticle> findByCompany(String company, Pageable pageable);

    // 학습 메일의 오늘의 기술블로그: 구독자가 마지막으로 받은 글 다음에 수집된 최근 글 하나
    Optional<NewsArticle> findFirstByIdGreaterThanAndPublishedAtAfterOrderByIdAsc(long id, Instant since);

    // 학습 메일의 실무 사례: 제목에 오늘 질문의 낱말이 들어간 기술블로그 글을 최근 것부터.
    // 대소문자를 가려서 찾는다(ORM이 Platform 속 orm에 걸리지 않게)
    @Query("SELECT a FROM NewsArticle a WHERE a.sourceKey IN :keys AND a.title LIKE CONCAT('%', :word, '%') ORDER BY a.publishedAt DESC")
    List<NewsArticle> findBySourceKeyInAndTitleContaining(@Param("keys") Collection<String> keys, @Param("word") String word, Pageable pageable);

    // 학습 메일의 기업 소식: 기간 안에 올라온 뉴스룸 글을 최근 것부터
    List<NewsArticle> findTop40BySourceKeyInAndPublishedAtAfterOrderByPublishedAtDesc(Collection<String> keys, Instant since);
}
