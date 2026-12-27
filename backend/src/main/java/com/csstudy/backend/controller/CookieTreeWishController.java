package com.csstudy.backend.controller;

import com.csstudy.backend.entity.CookieTreeWish;
import com.csstudy.backend.repository.CookieTreeWishRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1/points/cookie-tree/wishes")
@RequiredArgsConstructor
public class CookieTreeWishController {
    private static final Pattern BLOCKED = Pattern.compile(
            "씨발|시발|씨팔|ㅅㅂ|시팔|개새끼|병신|ㅂㅅ|좆|존나|지랄|ㅈㄹ|"
                    + "섹스|야동|야짤|포르노|자위|펠라|보지년|성매매|"
                    + "fuck|bitch|cunt|porn|nigger");
    private static final Pattern CONTACT = Pattern.compile(
            "(?:https?://|www\\.|[\\p{L}0-9._%+-]+@[\\p{L}0-9.-]+\\.[a-z]{2,}|0\\d{1,2}[- .]?\\d{3,4}[- .]?\\d{4})");

    private final CookieTreeWishRepository wishes;

    public record WishInput(String text) {}
    public record WishBoard(List<String> recent, String mine, long total) {}

    @GetMapping
    public ResponseEntity<WishBoard> list(@RequestHeader("X-Wish-Key") UUID browserId) {
        String mine = wishes.findById(browserId)
                .map(CookieTreeWish::getText).orElse("");
        var board = new WishBoard(wishes.findTop500ByOrderByUpdatedAtDescBrowserIdDesc()
                .stream().map(CookieTreeWish::getText).toList(), mine, wishes.count());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(board);
    }

    @PutMapping
    public ResponseEntity<WishBoard> save(@RequestBody WishInput input, @RequestHeader("X-Wish-Key") UUID browserId) {
        String text = validate(input.text());
        wishes.save(new CookieTreeWish(browserId, text));
        return list(browserId);
    }

    @DeleteMapping
    public ResponseEntity<WishBoard> remove(@RequestHeader("X-Wish-Key") UUID browserId) {
        wishes.deleteById(browserId);
        return list(browserId);
    }

    static String validate(String input) {
        String text = input == null ? "" : input.strip();
        if (text.isBlank() || text.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "소원은 1자 이상 120자 이하로 입력해 주세요.");
        }
        String normalized = Normalizer.normalize(text, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        String compact = normalized.replaceAll("[^\\p{L}\\p{N}]", "");
        if (BLOCKED.matcher(normalized).find() || BLOCKED.matcher(compact).find()
                || BLOCKED.matcher(Normalizer.normalize(text, Normalizer.Form.NFC)
                        .replaceAll("[^\\p{L}\\p{N}]", "")).find()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "사용할 수 없는 표현이 있어요. 욕설이나 성적인 표현을 빼고 다시 입력해 주세요.");
        }
        if (CONTACT.matcher(normalized).find()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "공개 소원에는 링크나 연락처를 적을 수 없어요.");
        }
        return text;
    }
}
