package com.csstudy.backend.chatbot;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class QueryEmbeddingCacheTest {
    private static final String QUESTION = "트랜잭션 격리 수준이 뭐야?";
    private final List<HybridIndex.Chunk> chunks = List.of(
        new HybridIndex.Chunk("db", "트랜잭션", "/notes", "트랜잭션 격리 수준은 동시 트랜잭션 사이에서 보이는 데이터를 결정합니다."),
        new HybridIndex.Chunk("net", "네트워크", "/notes", "TCP는 연결 기반 전송 프로토콜입니다."));

    private ChatbotIndex ready(GeminiClient client, float[][] vectors) throws Exception {
        var index = new ChatbotIndex(null, client, new ObjectMapper(), true);
        ReflectionTestUtils.setField(index, "active", new HybridIndex(chunks, vectors));
        ReflectionTestUtils.setField(index, "complete", true);
        return index;
    }

    @Test void onlySuccessfulHybridQueriesAreReused() throws Exception {
        var client = mock(GeminiClient.class);
        var index = ready(client, new float[][]{{1,0},{0,1}});
        index.search(QUESTION, false);
        verifyNoInteractions(client);
        when(client.embed(QUESTION,true)).thenThrow(new IllegalStateException()).thenReturn(new float[]{1,0});
        assertThrows(IllegalStateException.class, () -> index.search(QUESTION,true));
        var first = index.search(QUESTION,true);
        assertEquals(first,index.search(QUESTION,true));
        verify(client,times(2)).embed(QUESTION,true);
        String contextual = "문제 제목 "+QUESTION;
        when(client.embed(contextual,true)).thenReturn(new float[]{0,1});
        index.search(contextual,true);
        verify(client).embed(contextual,true);
    }

    @Test void evictsLeastRecentlyUsedVector() throws Exception {
        var client = mock(GeminiClient.class);
        when(client.embed(anyString(),eq(true))).thenReturn(new float[]{1,0});
        var index = ready(client,new float[][]{{1,0},{0,1}});
        for (int i=0;i<256;i++) index.search("question "+i,true);
        index.search("question 0",true);
        index.search("question 256",true);
        index.search("question 1",true);
        verify(client,times(1)).embed("question 0",true);
        verify(client,times(2)).embed("question 1",true);
    }

    @Test @EnabledIfEnvironmentVariable(named="CHATBOT_EMBED_TIMING", matches="1")
    void timeLiveMemoryHybridSearchAndGeneration() throws Exception {
        var model = spy(new GeminiClient(new ObjectMapper(), System.getenv("GEMINI_API_KEY"),
            "gemini-flash-lite-latest", System.getenv().getOrDefault("CHATBOT_EMBED_MODEL","gemini-embedding-001")));
        var vectors = new float[chunks.size()][];
        for (int i=0;i<chunks.size();i++) vectors[i]=model.embed(chunks.get(i).text(),false);
        var index = ready(model,vectors);
        var embedNanos = new AtomicLong();
        doAnswer(call -> {
            long before = System.nanoTime();
            Object result = call.callRealMethod();
            embedNanos.set(System.nanoTime()-before);
            return result;
        }).when(model).embed(QUESTION,true);
        long start=System.nanoTime();
        var first=index.search(QUESTION,true);
        long firstEnd=System.nanoTime();
        var repeated=index.search(QUESTION,true);
        long repeatEnd=System.nanoTime();
        assertEquals(first,repeated);
        assertEquals("db",first.get(0).source());
        verify(model,times(1)).embed(QUESTION,true);
        var references=index.withPublicGuides(repeated);
        long answerStart=System.nanoTime();
        var reply=model.answer(QUESTION,references);
        long answerEnd=System.nanoTime();
        assertEquals(GeminiClient.Intent.CS,reply.intent());
        System.out.printf("Hybrid miss %.2f ms (embedding %.2f ms), hit %.2f ms, generation %.2f ms%n",
            (firstEnd-start)/1e6,embedNanos.get()/1e6,(repeatEnd-firstEnd)/1e6,(answerEnd-answerStart)/1e6);
    }
}
