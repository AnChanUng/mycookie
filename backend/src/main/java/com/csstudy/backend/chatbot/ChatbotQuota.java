package com.csstudy.backend.chatbot;

import java.time.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.csstudy.backend.exception.CookieErrorCode;
import com.csstudy.backend.exception.CookieException;
import org.springframework.beans.factory.annotation.Value;

@Service
public class ChatbotQuota {
    private final JdbcTemplate db;
    private final int guest,user,total,escalation;
    private volatile boolean initialized;
    public ChatbotQuota(JdbcTemplate db,@Value("${CHATBOT_DAILY_GUEST:10}") int guest,
            @Value("${CHATBOT_DAILY_USER:50}") int user,@Value("${CHATBOT_DAILY_TOTAL:500}") int total,
            @Value("${CHATBOT_ESCALATION_DAILY:50}") int escalation){
        this.db=db; this.guest=guest; this.user=user; this.total=total; this.escalation=escalation;
    }
    public synchronized void initialize(){
        if(initialized) return;
        db.execute("create table if not exists chatbot_quota (day date, actor text, used int not null, primary key(day,actor))");
        initialized=true;
    }
    @Transactional
    public int reserve(String actor, boolean logged, boolean useModel){
        var day=LocalDate.now(ZoneId.of("Asia/Seoul"));
        int limit=logged?user:guest;
        db.update("delete from chatbot_quota where day < ?",day);
        int remaining = limit - increment(day, actor, limit, CookieErrorCode.CHATBOT_DAILY_LIMIT);
        if (useModel) increment(day, "total", total, CookieErrorCode.CHATBOT_TOTAL_LIMIT);
        return remaining;
    }
    /** 상위 모델 하루 한도. 한도를 넘으면 예외 없이 false만 돌려준다(상위 모델 없이 기존 답을 쓴다) */
    public boolean reserveEscalation(){
        if(escalation<=0) return false;
        var day=LocalDate.now(ZoneId.of("Asia/Seoul"));
        return !db.query("insert into chatbot_quota values (?,?,1) on conflict(day,actor) do update set used=chatbot_quota.used+1 where chatbot_quota.used < ? returning used",
            (rs,n)->rs.getInt(1),day,"escalation",escalation).isEmpty();
    }
    private int increment(LocalDate day,String key,int limit,CookieErrorCode exhausted){
        if(limit>0){
            var rows=db.query("insert into chatbot_quota values (?,?,1) on conflict(day,actor) do update set used=chatbot_quota.used+1 where chatbot_quota.used < ? returning used",
                (rs,n)->rs.getInt(1),day,key,limit);
            if(!rows.isEmpty()) return rows.get(0);
        }
        throw new CookieException(exhausted);
    }
}
