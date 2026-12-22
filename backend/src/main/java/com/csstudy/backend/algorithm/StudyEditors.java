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
    void require(Long userId, String code) {
        if (allowed(userId)) return;
        study.requireEditor(code);
        if (userId == null) return;
        try {
            editors.save(new AlgorithmEditor(userId, mark(userId)));
        } catch (RuntimeException e) {
            log.warn("코딩테스트 편집 계정을 기억하지 못했습니다: {}", e.getClass().getSimpleName());
        }
    }

    AlgorithmStudy.Detail save(Long userId, String code, String problemId, AlgorithmStudy.Edit edit) {
        require(userId, code);
        AlgorithmStudy.Detail saved = study.save(problemId, edit);
        // 노션에는 이미 들어갔으니, 기록을 남기다 실패해도 저장이 안 된 것처럼 알리지 않는다
        try {
            AlgorithmEdit row = new AlgorithmEdit();
            row.setUserId(userId);
            row.setProblemId(problemId);
            row.setMember(edit.member().strip());
            row.setLanguage(edit.language() == null || edit.language().length() > 40 ? null : edit.language());
            row.setCode(Objects.toString(edit.code(), ""));
            row.setRetro(edit.retro());
            row.setSavedAt(Instant.now());
            edits.save(row);
        } catch (RuntimeException e) {
            log.warn("코딩테스트 풀이 저장 기록을 남기지 못했습니다: {}", e.getClass().getSimpleName());
        }
        return saved;
    }

    private String mark(Long userId) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest((userId + ":" + study.editCode()).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
