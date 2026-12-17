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

    @Test void negatedFollowUpClaimsKeepEarlierEvidence() throws Exception {
        assertEquals(score("scope", "프로토타입은 조회할 때마다 새 객체를 준다."),
            score("scope", "프로토타입은 조회할 때마다 새 객체를 준다. 이 빈은 늘 같은 객체를 준다는 것은 아니다."));
        assertEquals(score("di", "final로 참조 재할당을 막는다."),
            score("di", "final로 참조 재할당을 막는다. 그 필드는 교체가 가능하다는 것이 아니다."));
        assertTrue(score("di", "필수 인수를 비우면 생성이 불가능하지 않다.")
            < score("di", "필수 인수를 비우면 생성이 불가능하다."));
    }

    @Test void rebuttalsAndNonRetractionsKeepEvidence() throws Exception {
        assertEquals(1, score("di", "final로 재할당을 막는다. 정정할 내용은 없다."));
        assertEquals(0, score("di", "final로 재할당을 막는다. 정정합니다. 막지 않는다."));
        assertEquals(1, score("di", "final로 재할당을 막는다. final로 재할당이 가능하다는 주장은 틀렸다."));
        assertEquals(0, score("di", "final로 재할당이 가능하다."));
        assertEquals(1, score("di", "생성자 인자로 저장소를 받는다. 이때 필드 주입만 가능하다는 설명은 틀렸다."));
        assertEquals(1, score("di", "생성자 인자로 저장소를 받는다. 이것은 필드 주입이 필요하다는 오해를 막는다."));
        assertEquals(1, score("di", "생성자 인자로 저장소를 받으므로 의존성에 대한 오해를 줄인다."));
        assertEquals(1, score("di", "서비스는 생성자 인자로 저장소를 전달받는다는 설명은 틀리지 않다."));
        assertEquals(0, score("di", "서비스는 생성자 인자로 저장소를 전달받는다는 설명은 틀렸다."));
        assertEquals(0, score("di", "생성자 인자로 저장소를 받는다. 이것은 틀렸다."));
        assertEquals(0, score("di", "생성자 인자로 저장소를 받는 것은 오해다."));
    }

    @Test void scopeAndScanClaimsCheckTheirTarget() throws Exception {
        assertEquals(1, score("scope", "같은 B를 계속 쓴다. 메서드 호출마다 자동으로 새 B로 교체되지 않는다."));
        assertEquals(0, score("scope", "메서드 호출마다 자동으로 새 B로 교체된다."));
        assertEquals(1, score("scope", "컨테이너당 같은 싱글톤 빈 하나를 공유한다. 프로토타입은 같은 빈 정의로 요청마다 여러 개를 만든다."));
        assertEquals(0, score("scope", "싱글톤도 같은 빈 정의로 여러 개를 만든다."));
        assertEquals(0, score("scope", "세 번 호출하면서 새 객체와 앞서 받은 B를 모두 사용한다"));
        assertEquals(1, score("scope", "세 번 호출하면서 앞서 받은 B를 모두 사용한다"));
        assertEquals(0, score("scope", "호출할 때마다 직접 생성한 팩토리에 새 객체를 요청한다"));
        assertEquals(1, score("scope", "호출할 때마다 팩토리에 새 객체를 요청한다"));
        assertEquals(0, score("scan", "Component는 Service를 포함한다."));
        assertEquals(1, score("scan", "Service는 Component를 포함한다."));
    }

    @Test void rejectsNegatedPredicatesButKeepsContrasts() throws Exception {
        assertEquals(0, score("di", "생성자 인자로 저장소를 받는 것은 아니다.\n필수 저장소가 누락되어도 생성 오류가 발생하지 않는다.\n"
            + "final 필드의 재할당 방지는 불가능하다.\n가짜 저장소를 전달하는 것은 아니다.\n컨테이너 없이 테스트하는 것은 불가능하다."));
        assertEquals(0, score("di", "서비스를 만들 때 협력자를 외부에서 넣지 않는다."));
        assertEquals(1, score("di", "서비스를 만들 때 협력자를 외부에서 넣는다."));
        assertEquals(1, score("di", "스프링 없이 단위 테스트는 불가능하지 않다."));
        assertEquals(0, score("scope", "메서드를 호출할 때마다 컨테이너에서 B를 찾아야 하는 것은 아니다."));
        assertEquals(1, score("scope", "메서드를 호출할 때마다 컨테이너에서 B를 찾아야 한다."));
        assertEquals(2, score("scope", "컨테이너에서 싱글톤 빈은 하나를 공유하고 프로토타입은 요청마다 새 인스턴스를 반환한다."));
        assertEquals(1, score("scope", "프로토타입은 같은 객체를 반환하는 대신 컨테이너에 요청할 때마다 새 객체를 준다."));
    }
}
