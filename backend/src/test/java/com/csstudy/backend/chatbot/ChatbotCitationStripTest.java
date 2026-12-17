package com.csstudy.backend.chatbot;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

class ChatbotCitationStripTest {
    @Test
    void 코드_블록_밖의_줄_끝_인용_번호만_뗀다() {
        String answer = String.join("\n",
            "배열은 0번부터 센다 [1].",
            "```java",
            "int first = items [1]",
            "```",
            "인덱스로 바로 찾는다 [2]");
        String expected = String.join("\n",
            "배열은 0번부터 센다.",
            "```java",
            "int first = items [1]",
            "```",
            "인덱스로 바로 찾는다");
        assertEquals(expected, ChatbotController.stripCitations(answer));
    }

    @Test
    void 코드_안의_언어_이름_붙은_펜스_줄로는_코드_블록을_닫지_않는다() {
        String answer = String.join("\n",
            "````markdown",
            "```java",
            "list [1]",
            "````",
            "설명 [2]");
        String expected = String.join("\n",
            "````markdown",
            "```java",
            "list [1]",
            "````",
            "설명");
        assertEquals(expected, ChatbotController.stripCitations(answer));
    }

    @Test
    void 여는_펜스보다_짧은_펜스로는_닫지_않는다() {
        String answer = String.join("\n",
            "````markdown", "```java", "```", "list [2]", "````", "설명 [3]");
        String expected = String.join("\n",
            "````markdown", "```java", "```", "list [2]", "````", "설명");
        assertEquals(expected, ChatbotController.stripCitations(answer));
    }

    @Test
    void 한_줄_인라인_코드는_펜스로_보지_않는다() {
        String answer = String.join("\n", "설명 [1]", "```java```", "설명 [2]");
        assertEquals(String.join("\n", "설명", "```java```", "설명"), ChatbotController.stripCitations(answer));
    }

    @Test
    void 목록_안에서_들여쓴_펜스도_코드_블록으로_본다() {
        String answer = String.join("\n",
            "- 예제", "", "    ```java", "    int first = items [1]", "    ```", "", "설명 [2]");
        String expected = String.join("\n",
            "- 예제", "", "    ```java", "    int first = items [1]", "    ```", "", "설명");
        assertEquals(expected, ChatbotController.stripCitations(answer));
    }

    @Test
    void 닫히지_않은_코드_블록_안도_그대로_둔다() {
        String answer = "설명 [1]\n```\nlist [2]";
        assertEquals("설명\n```\nlist [2]", ChatbotController.stripCitations(answer));
    }
}
