package com.csstudy.backend.chatbot;

import com.fasterxml.jackson.databind.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;
import java.nio.file.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class ChatbotEvalTest {
    interface Search { List<HybridIndex.Chunk> find(String question) throws Exception; }
    static int evaluate(String mode,Search search) throws Exception {
        var json=new ObjectMapper();
        var rows=new ArrayList<Map<String,Object>>();
        int hit=0, answerable=0, topOne=0;
        try(var in=new ClassPathResource("rag/eval-set.json").getInputStream()){
            for(var q:json.readTree(in).get("items")){
                var results=search.find(q.get("question").asText()).stream().map(HybridIndex.Chunk::source).toList();
                Set<String> gold=new HashSet<>();
                q.get("gold").forEach(g->gold.add(g.asText()));
                if(q.get("answerable").asBoolean()){
                    answerable++;
                    if(results.stream().anyMatch(gold::contains)) hit++;
                    if(!results.isEmpty() && gold.contains(results.get(0))) topOne++;
                }
                rows.add(Map.of("id",q.get("id").asText(),"results",results,"gold",gold));
            }
        }
        assertEquals(113,rows.size()); assertEquals(88,answerable);
        Path file=Path.of("build/reports/chatbot-"+mode+".json");
        Files.createDirectories(file.getParent());
        json.writerWithDefaultPrettyPrinter().writeValue(file.toFile(),Map.of("mode",mode,"hitsAt5",hit,"hitsAt1",topOne,"answerable",answerable,"rows",rows));
        return hit;
    }
    @Test void keywordBaseline() throws Exception {
        try(var in=new ClassPathResource("chatbot/public.json").getInputStream()){
            var chunks=List.of(new ObjectMapper().readValue(in,HybridIndex.Chunk[].class));
            var index=new HybridIndex(chunks,new float[chunks.size()][]);
            evaluate("bm25",q->index.search(q,List.of()));
        }
    }
}

@EnabledIfEnvironmentVariable(named="CHATBOT_EVAL",matches="1")
class ChatbotHybridEvalTest {
    private final ObjectMapper json=new ObjectMapper();
    private final GeminiClient gemini=new GeminiClient(json,System.getenv().getOrDefault("GEMINI_API_KEY",""),
            "gemini-flash-lite-latest",System.getenv().getOrDefault("CHATBOT_EMBED_MODEL","gemini-embedding-001"));
    float[] cached(String text,boolean query) throws Exception {
        var directory=Path.of("build/chatbot-eval-cache");
        Files.createDirectories(directory);
        var target=directory.resolve(ChatbotIndex.hash(gemini.embedModel+"|768|"+query+"|"+text)+".json");
        if(Files.exists(target)) return json.readValue(target.toFile(),float[].class);
        var vector=gemini.embed(text,query);
        var temp=Files.createTempFile(directory,"vector",".tmp");
        json.writeValue(temp.toFile(),vector);
        Files.move(temp,target,StandardCopyOption.REPLACE_EXISTING);
        Thread.sleep(1000);
        return vector;
    }
    @Test void evaluate() throws Exception {
        assertTrue(gemini.configured(),"Set GEMINI_API_KEY");
        try(var in=new ClassPathResource("chatbot/public.json").getInputStream()){
            var chunks=List.of(json.readValue(in,HybridIndex.Chunk[].class));
            var vectors=new float[chunks.size()][];
            for(int i=0;i<chunks.size();i++) vectors[i]=cached(chunks.get(i).text(),false);
            var index=new HybridIndex(chunks,vectors);
            int hits=ChatbotEvalTest.evaluate("hybrid",q->index.search(q,cached(q,true)));
            assertTrue(hits>=84,"Hit@5: "+hits+"/88");
        }
    }
}

// 같은 113문항으로 메모리 직접 비교와 pgvector(HNSW) 검색을 견준다. 벡터는 ChatbotHybridEvalTest와 같은 캐시를 쓴다.
// pgvector가 있는 PostgreSQL에서만 돈다. 평가용 테이블을 만들었다가 지우므로 운영 DB가 아닌 곳을 가리킨다.
//   $env:CHATBOT_PGVECTOR_URL = "jdbc:postgresql://localhost:5432/평가용DB"; $env:CHATBOT_PGVECTOR_USER, $env:CHATBOT_PGVECTOR_PASSWORD
@EnabledIfEnvironmentVariable(named="CHATBOT_PGVECTOR_URL",matches="jdbc:postgresql:.+")
class ChatbotPgvectorEvalTest {
    private final ChatbotHybridEvalTest vectors=new ChatbotHybridEvalTest();
    private static double percentile(List<Long> nanos,double p){
        var sorted=new ArrayList<>(nanos); Collections.sort(sorted);
        return sorted.get((int)Math.min(sorted.size()-1,Math.ceil(p*sorted.size())-1))/1_000_000.0;
    }
    @Test void compare() throws Exception {
        var json=new ObjectMapper();
        var db=new org.springframework.jdbc.core.JdbcTemplate(new org.springframework.jdbc.datasource.DriverManagerDataSource(
                System.getenv("CHATBOT_PGVECTOR_URL"),System.getenv().getOrDefault("CHATBOT_PGVECTOR_USER",""),System.getenv().getOrDefault("CHATBOT_PGVECTOR_PASSWORD","")));
        List<HybridIndex.Chunk> chunks;
        try(var in=new ClassPathResource("chatbot/public.json").getInputStream()){ chunks=List.of(json.readValue(in,HybridIndex.Chunk[].class)); }
        var embedded=new float[chunks.size()][];
        for(int i=0;i<chunks.size();i++) embedded[i]=vectors.cached(chunks.get(i).text(),false);
        var index=new HybridIndex(chunks,embedded);
        db.execute("create extension if not exists vector");
        db.execute("drop table if exists chatbot_eval_vectors");
        db.execute("create table chatbot_eval_vectors (idx int primary key, embedding vector("+ChatbotIndex.DIMENSIONS+") not null)");
        try {
            for(int i=0;i<chunks.size();i++) db.update("insert into chatbot_eval_vectors values (?,cast(? as vector))",i,ChatbotIndex.literal(embedded[i],'[',']'));
            db.execute("create index on chatbot_eval_vectors using hnsw (embedding vector_cosine_ops)");
            db.execute("analyze chatbot_eval_vectors");
            String sql="select idx from chatbot_eval_vectors where embedding <=> cast(? as vector) < 1 order by embedding <=> cast(? as vector) limit "+HybridIndex.CANDIDATES;
            var memory=new ArrayList<Long>(); var pg=new ArrayList<Long>();
            int[] sameTop={0,0};
            int memoryHits=ChatbotEvalTest.evaluate("memory",q->{
                float[] v=vectors.cached(q,true);
                long t=System.nanoTime(); var ranked=index.rankByVector(v); memory.add(System.nanoTime()-t);
                return index.search(q,ranked);
            });
            int pgHits=ChatbotEvalTest.evaluate("pgvector",q->{
                float[] v=vectors.cached(q,true); String literal=ChatbotIndex.literal(v,'[',']');
                long t=System.nanoTime(); var ranked=db.queryForList(sql,Integer.class,literal,literal); pg.add(System.nanoTime()-t);
                sameTop[1]++; if(ranked.equals(index.rankByVector(v))) sameTop[0]++;
                return index.search(q,ranked);
            });
            var report=new LinkedHashMap<String,Object>();
            report.put("chunks",chunks.size());
            report.put("hitsAt5",Map.of("memory",memoryHits,"pgvector",pgHits,"answerable",88));
            report.put("vectorStepMs",Map.of("memoryP50",percentile(memory,.5),"memoryP95",percentile(memory,.95),"pgvectorP50",percentile(pg,.5),"pgvectorP95",percentile(pg,.95)));
            report.put("sameTop20AsExact",sameTop[0]+"/"+sameTop[1]);
            Files.writeString(Path.of("build/reports/chatbot-pgvector-compare.json"),json.writerWithDefaultPrettyPrinter().writeValueAsString(report));
            System.out.println("chatbot-pgvector-compare "+report);
            assertTrue(pgHits>=memoryHits-1,"pgvector Hit@5 "+pgHits+" vs memory "+memoryHits);
        } finally {
            db.execute("drop table if exists chatbot_eval_vectors");
        }
    }
}
