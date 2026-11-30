package com.csstudy.backend.search;

import java.util.List;

/**
 * 검색용 임베딩(글을 뜻이 담긴 숫자 벡터로 바꾸는 것). 운영은 Gemini 임베딩(GeminiSearchEmbedder)을 쓰고,
 * 시험은 외부 요청 없이 정해진 벡터를 돌려주는 가짜로 바꿔 끼운다. 벡터는 768차원이고 길이 1로 맞춘다.
 */
public interface SearchEmbedder {

    int DIMENSIONS = 768;

    /** 키가 있어 임베딩을 만들 수 있는지. 없으면 의미 검색을 하지 않는다. */
    boolean available();

    /** 검색어 하나. */
    float[] embedQuery(String text) throws Exception;

    /** 색인할 글 여러 개(같은 순서로 돌려준다). */
    List<float[]> embedDocuments(List<String> texts) throws Exception;
}
