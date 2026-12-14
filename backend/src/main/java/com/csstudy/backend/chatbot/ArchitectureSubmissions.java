package com.csstudy.backend.chatbot;


import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;
import static org.springframework.http.HttpStatus.*;

@Service
class ArchitectureSubmissions {
    record Receipt(String status, ArchitectureGrader.Result result) {}
    record HistoryEntry(UUID id, String question, int version, java.time.Instant submittedAt) {}
    record SavedAnswer(String question, int version, String answer, ArchitectureGrader.Result result) {}
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final ArchitectureGrader grader;
    private final ChatbotQuota quota;
    private final ObjectMapper json;
    private boolean initialized;

    ArchitectureSubmissions(JdbcTemplate db, TransactionTemplate tx, ArchitectureGrader grader, ChatbotQuota quota, ObjectMapper json) {
        this.db = db;
        this.tx = tx;
        this.grader = grader;
        this.quota = quota;
        this.json = json;
    }

    private synchronized void initialize() {
        if (initialized) return;
        db.execute("""
            create table if not exists architecture_submissions (
                user_id bigint not null references users(id) on delete cascade,
                request_id uuid not null, question_id text not null, version integer not null,
                answer_hash text not null, status text not null, result_json text,
                created_at timestamp with time zone not null default current_timestamp,
                primary key (user_id, request_id))
            """);
        db.execute("alter table architecture_submissions add column if not exists saved_answer text");
        initialized = true;
    }

    Receipt submit(long owner, UUID key, ArchitectureGrader.Question q, int version, String answer, boolean keepAnswer) throws Exception {
        if (version != q.version()) throw new CookieException(CookieErrorCode.CONFLICT, "문항이 변경됐어요. 새로고침해 주세요.");
        initialize();
        String hash = ChatbotIndex.hash(answer);
        quota.initialize();
        boolean claimed = Boolean.TRUE.equals(tx.execute(status -> {
            int inserted = db.update("""
                insert into architecture_submissions(user_id,request_id,question_id,version,answer_hash,status)
                values (?,?,?,?,?,'pending') on conflict do nothing
                """, owner, key, q.id(), version, hash);
            if (inserted == 0) return false;
            grader.requireConfigured();
            quota.reserve("user:" + owner, true, true);
            return true;
        }));
        if (!claimed) {
            var saved = db.queryForMap("select * from architecture_submissions where user_id=? and request_id=?", owner, key);
            if (!q.id().equals(saved.get("question_id")) || !hash.equals(saved.get("answer_hash")) ||
                    !Integer.valueOf(version).equals(saved.get("version"))) {
                throw new CookieException(CookieErrorCode.CONFLICT, "같은 제출 번호에 다른 답안이 있어요.");
            }
            return receipt(owner, key);
        }
        ArchitectureGrader.Result result;
        try {
            result = grader.grade(q, answer);
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
            db.update("update architecture_submissions set status='failed' where user_id=? and request_id=?", owner, key);
            return new Receipt("failed", null);
        }
        db.update("update architecture_submissions set status='complete', result_json=?, saved_answer=? where user_id=? and request_id=?",
                json.writeValueAsString(result), keepAnswer ? answer : null, owner, key);
        return new Receipt("complete", result);
    }

    java.util.List<HistoryEntry> history(long owner, int page) {
        initialize();
        if (page < 0) throw new CookieException(CookieErrorCode.INVALID_REQUEST);
        return db.query("""
                select request_id,question_id,version,created_at from architecture_submissions
                where user_id=? and saved_answer is not null
                order by created_at desc, request_id desc limit 20 offset ?
                """, (rs,n) -> new HistoryEntry(rs.getObject(1,UUID.class), rs.getString(2),
                        rs.getInt(3), rs.getTimestamp(4).toInstant()), owner, (long) page * 20);
    }

    SavedAnswer saved(long owner, UUID key) throws Exception {
        initialize();
        var rows = db.queryForList("""
                select question_id,version,saved_answer,result_json from architecture_submissions
                where user_id=? and request_id=? and saved_answer is not null
                """, owner, key);
        if (rows.isEmpty()) throw new CookieException(CookieErrorCode.NOT_FOUND);
        var row = rows.get(0);
        return new SavedAnswer((String) row.get("question_id"), (Integer) row.get("version"),
                (String) row.get("saved_answer"), json.readValue((String) row.get("result_json"), ArchitectureGrader.Result.class));
    }

    void forget(long owner, UUID key) {
        initialize();
        int changed = db.update("""
                update architecture_submissions set saved_answer=null,result_json=null,status='deleted'
                where user_id=? and request_id=? and saved_answer is not null
                """, owner, key);
        if (changed == 0) throw new CookieException(CookieErrorCode.NOT_FOUND);
    }

    Receipt receipt(long owner, UUID key) throws Exception {
        initialize();
        var rows = db.queryForList("""
            select case when status='pending' and created_at < current_timestamp - interval '2' minute
                        then 'unconfirmed' else status end as state, result_json
            from architecture_submissions where user_id=? and request_id=?
            """, owner, key);
        if (rows.isEmpty()) throw new CookieException(CookieErrorCode.NOT_FOUND, "제출 기록을 찾을 수 없어요.");
        var row = rows.get(0);
        String value = (String) row.get("result_json");
        return new Receipt((String) row.get("state"), value == null ? null : json.readValue(value, ArchitectureGrader.Result.class));
    }
}
