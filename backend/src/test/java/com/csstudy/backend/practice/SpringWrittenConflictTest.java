package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenConflictTest {
    private static int score(String id, String text) throws Exception {
        var grader = new SpringWrittenPractice(new ObjectMapper());
        return grader.grade(id, new SpringWrittenPractice.Answer(text)).score();
    }

    @Test void deniesAffirmativeClaimsEvenWhenSupportedElsewhere() throws Exception {
        assertEquals(0, score("prototype", "조회할 때마다 새 객체를 만들지 않습니다."));
        assertEquals(0, score("qualifier", "타입으로 후보를 찾는다. 하지만 타입으로 후보를 찾지 않는다."));
        assertEquals(0, score("lifecycle", "소멸 시 연결을 닫지않는다."));
        assertEquals(0, score("cycle", "빈 생성 실패 없이 정상 기동한다."));
        assertEquals(0, score("scan", "결제 서비스는 범위 밖이라도 등록된다."));
    }

    @Test void preservesNegativeFactsAndUnrelatedEvidence() throws Exception {
        assertEquals(1, score("prototype", "소멸 콜백은 자동 호출되지 않는다."));
        assertEquals(1, score("scan", "결제 서비스는 범위 밖이라 등록되지 않는다."));
        assertEquals(2, score("proxy", "프록시가 어드바이스를 실행한다. 내부 호출은 프록시를 우회해 어드바이스가 적용되지 않는다."));
        assertEquals(1, score("qualifier", "타입으로 후보를 찾지만 Qualifier로 후보를 좁히지 않는다."));
        assertEquals(1, score("qualifier", "타입으로 후보를 찾는다. Qualifier로 후보를 좁히지 않는다."));
        assertEquals(1, score("prototype", "조회마다 새 객체를 만들지 않는다. 정정하면 조회마다 새 객체를 만든다."));
    }

    @Test void negationOnlyCancelsTheNegatedClaim() throws Exception {
        assertEquals(2, score("qualifier",
            "타입으로 후보를 찾는다. 타입으로 후보를 찾되 이름만 비교하는 것은 아니며 Qualifier로 후보를 좁힌다."));
        assertEquals(1, score("di", "final은 참조 재할당을 막지만 객체 내부 데이터를 덮어쓸 수 있다."));
        assertEquals(1, score("cycle", "빈 생성 실패로 기동이 중단된다. 오류 없이 기동할 수 없다."));
        assertEquals(1, score("prototype", "조회마다 같은 인스턴스는 아니고 새 인스턴스를 만든다."));
        assertEquals(1, score("scope", "여러 번 호출해도 B는 처음 주입받은 객체와 동일하다."));
        assertEquals(0, score("scope", "여러 번 호출해도 B는 처음 주입받은 객체와 동일하지 않다."));
        assertEquals(0, score("cycle", "빈 생성 실패 없이 정상 기동한다."));
    }
}
