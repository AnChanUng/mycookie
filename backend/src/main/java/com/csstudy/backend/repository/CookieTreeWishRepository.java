package com.csstudy.backend.repository;

import com.csstudy.backend.entity.CookieTreeWish;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface CookieTreeWishRepository extends JpaRepository<CookieTreeWish, UUID> {
    List<CookieTreeWish> findTop100ByOrderByUpdatedAtDescBrowserIdDesc();
}
