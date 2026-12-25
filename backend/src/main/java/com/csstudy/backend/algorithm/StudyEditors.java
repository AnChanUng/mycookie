package com.csstudy.backend.algorithm;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Objects;

/** 스터디 화면에서 고칠 수 있는 계정과 저장한 기록 */
@Service
@RequiredArgsConstructor
@Slf4j
class StudyEditors {

    private final AlgorithmStudy study;
    private final AlgorithmEditorRepository editors;
    private final AlgorithmEditRepository edits;

    boolean allowed(Long userId) {
        return userId != null && study.editable() && editors.findById(userId).filter(e -> e.getCodeMark().equals(mark(userId))).isPresent();
    }

    /** 고칠 수 있는지 보고, 코드를 맞게 넣은 계정은 기억해 다음부터 묻지 않는다 */
    void require(Long userId, String code, String from) {
        if (allowed(userId)) return;
        study.requireEditor(code, from);
        if (userId == null) return;
        try {
            editors.save(new AlgorithmEditor(userId, mark(userId)));
        } catch (RuntimeException e) {
            log.warn("코딩테스트 편집 계정을 기억하지 못했습니다: {}", e.getClass().getSimpleName());
        }
    }

    AlgorithmStudy.Detail save(Long userId, String code, String from, String problemId, AlgorithmStudy.Edit edit) {
        require(userId, code, from);
        AlgorithmEdit before = before(problemId, edit);
        AlgorithmStudy.Detail saved = study.save(problemId, edit);
        // 노션에는 이미 들어갔으니, 기록을 남기다 실패해도 저장이 안 된 것처럼 알리지 않는다
        try {
            String member = edit.member().strip();
            if (before != null && !recorded(before)) edits.save(before);
            edits.save(row(userId, problemId, member, edit.language(), Objects.toString(edit.code(), ""), edit.retro()));
        } catch (RuntimeException e) {
            log.warn("코딩테스트 풀이 저장 기록을 남기지 못했습니다: {}", e.getClass().getSimpleName());
        }
        return saved;
    }

    // 덮어쓰기 전 내용
    private AlgorithmEdit before(String problemId, AlgorithmStudy.Edit edit) {
        String member = Objects.toString(edit.member(), "").strip();
        AlgorithmStudy.Solution old = study.detail(problemId).solutions().stream().filter(s -> s.member().equals(member)).findFirst().orElse(null);
        if (old == null) return null;
        SolutionBody.Code code = old.codes().stream().filter(c -> c.id().equals(edit.codeId())).findFirst().orElse(null);
        if ((code == null || code.text().isBlank()) && old.retro().isBlank()) return null;
        return row(null, problemId, member, code == null ? null : code.language(), code == null ? "" : code.text(), old.retro());
    }

    // 다른 곳에서 온 코드는 저장 기록에 없다
    private boolean recorded(AlgorithmEdit before) {
        return edits.findByProblemIdOrderByIdAsc(before.getProblemId()).stream().anyMatch(r -> r.getMember().equals(before.getMember())
                && plain(r.getCode()).equals(plain(before.getCode())) && plain(r.getRetro()).equals(plain(before.getRetro())));
    }

    private static String plain(String text) { return Objects.toString(text, "").replace("\r\n", "\n").strip(); }

    private static AlgorithmEdit row(Long userId, String problemId, String member, String language, String code, String retro) {
        AlgorithmEdit row = new AlgorithmEdit();
        row.setUserId(userId);
        row.setProblemId(problemId);
        row.setMember(member);
        row.setLanguage(language == null || language.length() > 40 ? null : language);
        row.setCode(code);
        row.setRetro(retro);
        row.setSavedAt(Instant.now());
        return row;
    }

    private String mark(Long userId) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest((userId + ":" + study.editCode()).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
