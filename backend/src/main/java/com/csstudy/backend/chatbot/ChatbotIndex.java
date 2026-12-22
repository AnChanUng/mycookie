package com.csstudy.backend.chatbot;

import com.csstudy.backend.gemini.GeminiHttp;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

// 쿠키 도우미 자료 색인. 공개 자료 조각(chatbot/public.json)을 Gemini로 임베딩해 chatbot_chunks에 둔다.
//  - DB에 pgvector가 있으면 embedding 칸을 vector(768)로 두고 HNSW 인덱스로 뜻이 가까운 조각을 DB에서 찾는다.
//    예전 real[] 칸은 같은 값을 vector로 바꿔 옮기므로 임베딩을 다시 요청하지 않는다.
//  - pgvector가 없으면 real[] 칸에 두고 서버 메모리에 올려 직접 비교한다(예전 방식).
//  - 조각 해시가 같으면 임베딩을 다시 만들지 않는다. 색인이 끝나기 전이나 벡터 검색이 실패하면 BM25만 쓴다.
@Service
public class ChatbotIndex {
    private static final Logger log = LoggerFactory.getLogger(ChatbotIndex.class);
    static final int DIMENSIONS = 768;
    // Only query vectors are reused. Retrieval always uses the current index.
    private final Map<String,float[]> queryVectors = Collections.synchronizedMap(
        new LinkedHashMap<>(64, 0.75f, true) {
            @Override protected boolean removeEldestEntry(Map.Entry<String,float[]> eldest) {
                return size() > 256;
            }
        });
    private final JdbcTemplate db;
    private final GeminiClient gemini;
    private final List<HybridIndex.Chunk> chunks;
    private final List<HybridIndex.Chunk> publicGuides;
    record Guide(String title, String url, String text, String question) {}
    private final Map<String,Guide> suggestedGuides = new HashMap<>();
    Optional<Guide> suggestedGuide(String question) { return Optional.ofNullable(suggestedGuides.get(question)); }
    private final boolean enabled;
    private volatile HybridIndex active;
    private volatile boolean complete;
    private volatile boolean pgvector;
    private volatile Map<String,Integer> positions = Map.of();
    public ChatbotIndex(JdbcTemplate db,GeminiClient gemini,ObjectMapper json,@Value("${CHATBOT_ENABLED:true}") boolean enabled) throws Exception {
        this.db=db; this.gemini=gemini; this.enabled=enabled;
        try(var in=new ClassPathResource("chatbot/public.json").getInputStream()) {
            chunks=List.of(json.readValue(in,HybridIndex.Chunk[].class));
        }
        try(var in=new ClassPathResource("chatbot/guides.json").getInputStream()) {
            for (var guide : json.readValue(in, Guide[].class)) {
                if (guide.question() != null) suggestedGuides.put(guide.question(), guide);
            }
        }
        publicGuides = chunks.stream().filter(c -> c.source().startsWith("guide/")).toList();
        active=new HybridIndex(chunks,new float[chunks.size()][]);
    }
    List<HybridIndex.Chunk> withPublicGuides(List<HybridIndex.Chunk> hits) {
        var references = new LinkedHashSet<>(hits);
        references.addAll(publicGuides);
        return List.copyOf(references);
    }
    public boolean enabled(){ return enabled && gemini.configured(); }
    public boolean complete(){ return complete; }
    /** 벡터를 찾는 곳: pgvector(DB) 또는 memory(서버 메모리) */
    public String vectorStore(){ return pgvector ? "pgvector" : "memory"; }
    @EventListener(ApplicationReadyEvent.class)
    public void start(){
        if(!enabled()) return;
        // 운영 이미지가 JDK 17이라 가상 스레드 대신 데몬 스레드로 돌린다
        Thread task=new Thread(()->{
            try { build(); }
            catch(Exception e){ log.warn("Chatbot indexing incomplete ({}), using keyword search",e.getClass().getSimpleName()); }
        },"chatbot-index");
        task.setDaemon(true);task.start();
    }
    private void build() throws Exception {
        db.execute("create table if not exists chatbot_chunks (hash varchar(64) primary key, source text not null, title text not null, body text not null, embedding real[] not null)");
        boolean vectorDb=preparePgvector();
        var hashes=new ArrayList<String>(chunks.size());
        var wanted=new LinkedHashMap<String,Integer>();
        for(int i=0;i<chunks.size();i++){
            var c=chunks.get(i);
            String hash=hash(gemini.embedModel+"|"+DIMENSIONS+"|"+c.source()+"|"+c.text());
            hashes.add(hash);
            wanted.putIfAbsent(hash,i);
        }
        var stored=new HashSet<>(db.queryForList("select hash from chatbot_chunks",String.class));
        float[][] vectors=new float[chunks.size()][];
        int created=0;
        for(int i=0;i<chunks.size();i++){
            String hash=hashes.get(i);
            if(stored.contains(hash)){
                if(!vectorDb) vectors[i]=parse(db.queryForObject("select embedding::text from chatbot_chunks where hash=?",String.class,hash));
                continue;
            }
            var c=chunks.get(i);
            float[] vector;
            try {
                vector=gemini.embed(c.text(),false);
            } catch (GeminiHttp.StatusException failure) {
                log.warn("Chatbot indexing stopped during document embedding (Gemini HTTP {}), using keyword search", failure.status());
                return;
            } catch (GeminiClient.EmbeddingFailure failure) {
                log.warn("Chatbot indexing stopped during document embedding ({}), using keyword search", failure.reason);
                return;
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception failure) {
                log.warn("Chatbot indexing stopped during document embedding ({}), using keyword search", failure.getClass().getSimpleName());
                return;
            }
            if(vectorDb) db.update("insert into chatbot_chunks values (?,?,?,?,cast(? as vector)) on conflict do nothing",hash,c.source(),c.title(),c.text(),literal(vector,'[',']'));
            else db.update("insert into chatbot_chunks values (?,?,?,?,?::real[]) on conflict do nothing",hash,c.source(),c.title(),c.text(),literal(vector,'{','}'));
            stored.add(hash);
            vectors[i]=vector;
            created++;
            Thread.sleep(1000);
        }
        if(vectorDb){
            // 자료가 바뀌어 더 쓰지 않는 조각은 지워야 DB 검색 결과에 섞이지 않는다
            int removed=0;
            for(String hash:stored) if(!wanted.containsKey(hash)) removed+=db.update("delete from chatbot_chunks where hash=?",hash);
            positions=Map.copyOf(wanted);
            active=new HybridIndex(chunks,null);
            pgvector=true;
            log.info("Chatbot index ready on pgvector ({} chunks, {} embedded, {} removed)",wanted.size(),created,removed);
        } else {
            active=new HybridIndex(chunks,vectors);
            log.info("Chatbot index ready in memory ({} chunks, {} embedded)",chunks.size(),created);
        }
        complete=true;
    }
    /** PostgreSQL에 vector 확장이 있으면 embedding 칸을 vector(768)로 바꾸고 HNSW 인덱스를 만든다. */
    private boolean preparePgvector(){
        try {
            String product=db.execute((ConnectionCallback<String>) c->c.getMetaData().getDatabaseProductName());
            if(!"PostgreSQL".equalsIgnoreCase(product)) return false;
            try { db.execute("create extension if not exists vector"); }
            catch(Exception race){ /* 의미 검색 색인이 같은 때 만들었을 수 있다 */ }
            Integer installed=db.queryForObject("select count(*) from pg_extension where extname='vector'",Integer.class);
            if(installed==null || installed==0){ log.info("Chatbot vectors stay in memory (no pgvector)"); return false; }
            String type=db.queryForObject("select udt_name from information_schema.columns where table_name='chatbot_chunks' and column_name='embedding' and table_schema=current_schema()",String.class);
            if(!"vector".equals(type)){
                db.execute("alter table chatbot_chunks alter column embedding type vector("+DIMENSIONS+") using embedding::vector("+DIMENSIONS+")");
                log.info("Chatbot embeddings moved from real[] to vector({})",DIMENSIONS);
            }
            db.execute("create index if not exists idx_chatbot_chunks_hnsw on chatbot_chunks using hnsw (embedding vector_cosine_ops)");
            return true;
        } catch(Exception e){
            log.warn("pgvector unavailable for chatbot ({}), vectors stay in memory",e.getClass().getSimpleName());
            return false;
        }
    }
    /** pgvector에서 질문과 코사인 거리가 가까운 조각 번호(가까운 순서) */
    private List<Integer> nearest(float[] query){
        var map=positions;
        var ranked=new ArrayList<Integer>();
        for(String hash:db.queryForList("select hash from chatbot_chunks where embedding <=> cast(? as vector) < 1 order by embedding <=> cast(? as vector) limit "+HybridIndex.CANDIDATES,
                String.class,literal(query,'[',']'),literal(query,'[',']'))){
            Integer i=map.get(hash);
            if(i!=null) ranked.add(i);
        }
        return ranked;
    }
    static float[] parse(String value){
        String[] parts=value.substring(1,value.length()-1).split(",");
        if(parts.length!=DIMENSIONS) throw new IllegalStateException("Invalid cached vector");
        float[] vector=new float[DIMENSIONS];
        for(int j=0;j<DIMENSIONS;j++) vector[j]=Float.parseFloat(parts[j].strip());
        return vector;
    }
    static String literal(float[] v,char open,char close){
        var s=new StringBuilder(v.length*10).append(open);
        for(int i=0;i<v.length;i++) s.append(i>0?",":"").append(v[i]);
        return s.append(close).toString();
    }
    static String hash(String text) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
    }
    public List<HybridIndex.Chunk> search(String q,boolean hybrid) throws Exception {
        if(!hybrid) return active.search(q,List.of());
        if(!complete) throw new IllegalStateException("Hybrid index not ready");
        String key=hash(gemini.embedModel+"|"+DIMENSIONS+"|"+q);
        float[] query=queryVectors.get(key);
        if(query==null){
            // Network I/O outside the map lock: unrelated queries need not wait.
            query=gemini.embed(q,true);
            queryVectors.put(key,query);
        }
        return pgvector ? active.search(q,nearest(query)) : active.search(q,query);
    }
}
