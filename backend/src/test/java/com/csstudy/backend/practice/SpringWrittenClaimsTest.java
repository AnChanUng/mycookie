package com.csstudy.backend.practice;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SpringWrittenClaimsTest {
    private final SpringWrittenPractice grader = new SpringWrittenPractice(new ObjectMapper());

    SpringWrittenClaimsTest() throws Exception {}

    @Test void rankOnlyEligibleQuotesAndKeepFirstOnTies() {
        var grade = grader.grade("di", new SpringWrittenPractice.Answer(
            "생성자 인수로 저장소를 건넨다. 서비스는 생성자 인자로 저장소를 전달받는다."));
        assertEquals("서비스는 생성자 인자로 저장소를 전달받는다", grade.items().get(0).evidence());
        var tie = grader.grade("di", new SpringWrittenPractice.Answer(
            "생성자 인자로 저장소를 받는다. 생성자인자로 저장소를 받는다."));
        assertEquals("생성자 인자로 저장소를 받는다", tie.items().get(0).evidence());
    }

    @Test void keepUnrelatedSubjectsAndRebuttalsSeparate() {
        check("di", "00100", "final로 참조 재할당을 막는다. 그 필드의 내부 데이터는 변경할 수 있다.");
        check("di", "00100", "final로 재할당을 막는다. 그 필드를 교체할 수 있다는 주장은 틀렸다.");
        check("di", "00100", "final로 재할당을 막는다. 다른 설정 필드도 있다. 이 필드는 교체가 가능하다.");
        check("di", "00000", "로그 자리를 비우면 빌드에 실패한다. 프레임워크 없이 서비스를 직접 검사할 수 없다.");
        check("di", "00000", "실제 저장소 대신 미리 정한 값을 반환하는 객체를 주입하지 않는다.");
        check("scope", "01000", "프로토타입은 조회할 때마다 새 객체를 준다. 이 빈은 늘 같은 객체를 반환하지 않는다.");
        // 같은 문장에서 반대 주장을 반박한 뒤 이어지는 올바른 절은 따로 인정한다.
        check("di", "00001", "스프링 컨테이너가 반드시 필요하다는 설명은 틀렸고 스프링 없이 단위 테스트한다.");
        check("di", "00100", "final은 재할당이 가능하다는 주장은 틀렸고 final로 참조 재할당을 막는다.");
        // 이어 붙인 문장만 근거일 때도 바로 뒤의 반박이 그 근거를 취소한다.
        check("di", "00100", "의존 필드는 한 번만 할당한다. 이 필드는 다른 객체로 교체하지 못한다.");
        check("di", "00000", "의존 필드는 한 번만 할당한다. 이 필드는 다른 객체로 교체하지 못한다. 하지만 그 필드는 교체가 가능하다.");
    }

    @Test void separateNegatedOutcomesFromNegatedActions() {
        check("cycle", "00000", "공통 기능을 분리해 순환을 끊는다. 하지만 공통 기능을 분리해 순환을 끊는 건 아닙니다.");
        check("cycle", "00000", "공통 책임을 분리해서 서로 의존하지 않게 하는 것은 아니다.");
        check("cycle", "00001", "공통 책임을 분리해 서로 의존하지 않도록 한다. 다른 관심사까지 분리하지 않는다.");
        check("proxy", "00000", "내부 호출은 프록시를 우회해 advice가 적용되지 않는 건 아니다.");
        check("proxy", "00000", "자기 호출은 프록시를 우회해 부가 기능이 빠진다. 하지만 자기 호출은 프록시를 우회해도 부가 기능이 빠지지 않는다.");
        check("di", "00000", "주문 항목 객체를 전달한다.");
        check("scope", "00000", "HTTP 요청마다 ObjectProvider라는 이름만 기록한다.");
    }

    private void check(String question, String expected, String answer) {
        var grade = grader.grade(question, new SpringWrittenPractice.Answer(answer));
        var bits = new StringBuilder();
        for (var item : grade.items()) {
            String quote = item.evidence();
            if (quote != null) assertTrue(!quote.isBlank() && answer.contains(quote), answer);
            bits.append(quote == null ? '0' : '1');
        }
        assertEquals(expected, bits.toString(), answer);
        assertEquals(expected.chars().filter(bit -> bit == '1').count(), grade.score(), answer);
    }
}
