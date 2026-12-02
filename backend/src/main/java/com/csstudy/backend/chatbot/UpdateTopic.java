package com.csstudy.backend.chatbot;

import java.util.regex.Pattern;

enum UpdateTopic {
    ALGORITHMS("알고리즘", "알고리즘|자료구조|이진 탐색|정렬|그래프 탐색|동적 계획법|\\b(algorithm|bfs|dfs)\\b"),
    DATABASES("데이터베이스", "데이터베이스|트랜잭션|격리 수준|\\b(sql|database|postgresql|mysql)\\b"),
    NETWORKS("네트워크", "네트워크|\\b(http|https|tcp|udp|dns)\\b"),
    SYSTEMS("운영체제", "운영체제|교착 상태|스케줄링|가상 메모리|스레드|\\b(deadlock|thread)\\b"),
    DEVELOPMENT("애플리케이션 개발", "스프링|자바|리액트|테스트 코드|\\b(java|spring|react|javascript|jpa)\\b"),
    OTHER("개발 기초", "");

    final String label;
    private final Pattern keywords;

    UpdateTopic(String label, String keywords) {
        this.label = label;
        this.keywords = Pattern.compile(keywords, Pattern.CASE_INSENSITIVE);
    }

    static UpdateTopic fromQuestion(String question) {
        for (var topic : values()) {
            if (topic != OTHER && topic.keywords.matcher(question).find()) return topic;
        }
        return OTHER;
    }
}
