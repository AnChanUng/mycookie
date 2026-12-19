package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

class SpringWrittenConceptTest {
    private final SpringWrittenPractice practice = new SpringWrittenPractice(new ObjectMapper());

    SpringWrittenConceptTest() throws Exception {}

    // Never count an abstention as a successful rejection.
    private void check(String id, String expected, String answer) {
        var grade = practice.grade(id, new SpringWrittenPractice.Answer(answer));
        StringBuilder decisions = new StringBuilder();
        for (var item : grade.items()) {
            decisions.append(item.holdReason() != null ? '?' : item.evidence() != null ? '1' : '0');
        }
        assertEquals(expected, decisions.toString(), answer);
    }

    @Test void distinguishContainerBoundaryAndRepeatedLookup() {
        check("scope", "10000", "동일한 컨테이너 안이라면 같은 싱글톤 빈 정의에 인스턴스 하나가 배정된다.");
        check("scope", "00000", "서로 다른 컨테이너라도 무조건 싱글톤 빈 하나를 공유하게 된다.");
        check("scope", "01000", "프로토타입은 매번 컨테이너에 요청하면 별개의 인스턴스가 반환된다.");
        check("scope", "00100", "A가 생성될 때 B가 딱 한 번 들어온다.");
    }

    @Test void preserveDependencyDirection() {
        check("cycle", "10000", "A가 구성되려면 B가 먼저 준비돼야 한다.");
        check("cycle", "01000", "B를 인스턴스화하려면 A가 선행되어야 한다.");
        check("cycle", "00000", "A를 구성하는 데 B가 선행할 필요가 없다.");
        check("cycle", "11000", "A의 생성자엔 B를, B의 생성자엔 A를 넣어야 한다.");
    }

    @Test void requireActualDependencyAndCompilationFailure() {
        check("di", "00000", "저장소의 경로만 생성자 인자로 넘기고 직접 만든다.");
        check("di", "01000", "필수 인자를 빼고 호출하면 컴파일이 막힌다.");
        check("di", "00000", "필수 인자를 빼고 호출해도 빌드 오류는 발생하지 않는다.");
        check("di", "00100", "저장소 필드를 final로 두면 다른 구현체를 대입할 수 없다.");
    }

    @Test void distinguishLifecycleActors() {
        check("prototype", "01000", "초기화는 컨테이너가 처리해 준다.");
        check("prototype", "00000", "컨테이너 대신 클라이언트가 초기화를 처리한다.");
        check("prototype", "00010", "자원 반환 책임이 호출자에게 있다.");
        check("prototype", "00000", "사용자는 자원을 반환할 의무가 없다.");
    }
}
