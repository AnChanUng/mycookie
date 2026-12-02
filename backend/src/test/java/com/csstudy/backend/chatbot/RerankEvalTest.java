package com.csstudy.backend.chatbot;

import ai.djl.huggingface.tokenizers.Encoding;
import ai.djl.huggingface.tokenizers.HuggingFaceTokenizer;
import ai.djl.util.PairList;
import ai.onnxruntime.*;
import com.fasterxml.jackson.databind.*;
import java.io.File;
import java.nio.file.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;

// 쿠키 도우미 재정렬(cross-encoder) 모델 비교. 1차 검색 후보 10개를 모델마다 다시 매겨 Hit@1, Hit@5, MRR@5,
// 질문당 재정렬 지연(p50, p95), 근거 없는 질문을 가르는 점수 기준을 잰다. 모델은 ONNX로 JVM 안에서 돌린다.
//   RERANK_MODELS : 모델 폴더(model.onnx, tokenizer.json)를 경로 구분자(Windows ;)로 이어 적는다
//   RERANK_THREADS: ONNX Runtime 스레드 수(기본 4). 홈서버처럼 약한 CPU를 흉내 낼 때 줄인다
//   RERANK_MAX_TOKENS: 질문과 조각을 합친 최대 토큰(기본 512). 넘으면 조각 쪽을 자른다
//   RERANK_HYBRID=1 : 후보를 BM25 대신 BM25 + 벡터 RRF로 뽑는다(ChatbotHybridEvalTest 벡터 캐시나 GEMINI_API_KEY 필요)
// 결과: build/reports/rerank-eval.json
@EnabledIfEnvironmentVariable(named="RERANK_MODELS",matches=".+")
class RerankEvalTest {
    static final int CANDIDATES=10, WARMUP=5;
    record Question(String id,String text,Set<String> gold,boolean answerable){}
    record Ranked(List<String> sources,List<Double> scores,long nanos){}

    static final class CrossEncoder implements AutoCloseable {
        final OrtEnvironment env=OrtEnvironment.getEnvironment();
        final OrtSession session;
        final HuggingFaceTokenizer tokenizer;
        final Set<String> inputs;
        CrossEncoder(Path dir,int threads,int maxTokens) throws Exception {
            var options=new OrtSession.SessionOptions();
            options.setIntraOpNumThreads(threads);
            options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
            session=env.createSession(dir.resolve("model.onnx").toString(),options);
            inputs=session.getInputNames();
            tokenizer=HuggingFaceTokenizer.builder().optTokenizerPath(dir.resolve("tokenizer.json"))
                    .optMaxLength(maxTokens).optTruncateSecondOnly().optPadding(true).build();
        }
        /** 질문과 각 조각의 관련도(로짓에 시그모이드). 한 번의 배치로 계산한다. */
        double[] score(String question,List<String> passages) throws Exception {
            var pairs=new PairList<String,String>();
            for(String p:passages) pairs.add(question,p);
            Encoding[] encoded=tokenizer.batchEncode(pairs);
            int batch=encoded.length, length=encoded[0].getIds().length;
            long[][] ids=new long[batch][], mask=new long[batch][], types=new long[batch][];
            for(int i=0;i<batch;i++){ ids[i]=encoded[i].getIds(); mask[i]=encoded[i].getAttentionMask(); types[i]=encoded[i].getTypeIds(); }
            var feed=new HashMap<String,OnnxTensor>();
            try {
                feed.put("input_ids",OnnxTensor.createTensor(env,ids));
                feed.put("attention_mask",OnnxTensor.createTensor(env,mask));
                if(inputs.contains("token_type_ids")) feed.put("token_type_ids",OnnxTensor.createTensor(env,types));
                try(var result=session.run(feed)){
                    Object value=result.get(0).getValue();
                    double[] scores=new double[batch];
                    for(int i=0;i<batch;i++){
                        double logit=value instanceof float[][] m ? m[i][0] : ((float[])value)[i];
                        scores[i]=1/(1+Math.exp(-logit));
                    }
                    return scores;
                }
            } finally { feed.values().forEach(OnnxTensor::close); }
        }
        @Override public void close() throws Exception { session.close(); tokenizer.close(); }
    }

    static List<Question> questions() throws Exception {
        var out=new ArrayList<Question>();
        try(var in=new ClassPathResource("rag/eval-set.json").getInputStream()){
            for(var q:new ObjectMapper().readTree(in).get("items")){
                var gold=new HashSet<String>(); q.get("gold").forEach(g->gold.add(g.asText()));
                out.add(new Question(q.get("id").asText(),q.get("question").asText(),gold,q.get("answerable").asBoolean()));
            }
        }
        return out;
    }
    static double percentile(List<Long> nanos,double p){
        var sorted=new ArrayList<>(nanos); Collections.sort(sorted);
        return sorted.get((int)Math.max(0,Math.ceil(p*sorted.size())-1))/1_000_000.0;
    }
    static Map<String,Object> metrics(List<Question> qs,List<Ranked> ranked){
        int answerable=0,hit1=0,hit5=0; double mrr=0;
        for(int i=0;i<qs.size();i++){
            var q=qs.get(i); if(!q.answerable()) continue; answerable++;
            var top=ranked.get(i).sources();
            for(int r=0;r<Math.min(5,top.size());r++) if(q.gold().contains(top.get(r))){ if(r==0) hit1++; hit5++; mrr+=1.0/(r+1); break; }
        }
        var m=new LinkedHashMap<String,Object>();
        m.put("hitAt1",String.format("%d/%d (%.1f%%)",hit1,answerable,100.0*hit1/answerable));
        m.put("hitAt5",String.format("%d/%d (%.1f%%)",hit5,answerable,100.0*hit5/answerable));
        m.put("mrrAt5",String.format("%.3f",mrr/answerable));
        return m;
    }
    /** 최고 점수가 기준보다 낮으면 근거 없음으로 본다. (살린 답할 질문 비율 + 거부한 못 답할 질문 비율)/2가 가장 큰 기준 */
    static Map<String,Object> threshold(List<Question> qs,List<Ranked> ranked){
        double best=-1,bestT=0; int keptAt=0,refusedAt=0,ans=0,unans=0;
        for(var q:qs) if(q.answerable()) ans++; else unans++;
        for(int step=1;step<1000;step++){
            double t=step/1000.0; int kept=0,refused=0;
            for(int i=0;i<qs.size();i++){
                double top=ranked.get(i).scores().isEmpty()?0:ranked.get(i).scores().get(0);
                if(qs.get(i).answerable() && top>=t) kept++;
                if(!qs.get(i).answerable() && top<t) refused++;
            }
            double score=(1.0*kept/ans+1.0*refused/unans)/2;
            if(score>best){ best=score; bestT=t; keptAt=kept; refusedAt=refused; }
        }
        var m=new LinkedHashMap<String,Object>();
        m.put("threshold",bestT);
        m.put("answerableRefused",String.format("%d/%d",ans-keptAt,ans));
        m.put("unanswerableAnswered",String.format("%d/%d",unans-refusedAt,unans));
        return m;
    }

    @Test void compare() throws Exception {
        var json=new ObjectMapper();
        List<HybridIndex.Chunk> chunks;
        try(var in=new ClassPathResource("chatbot/public.json").getInputStream()){ chunks=List.of(json.readValue(in,HybridIndex.Chunk[].class)); }
        boolean hybrid="1".equals(System.getenv("RERANK_HYBRID"));
        HybridIndex index;
        ChatbotHybridEvalTest vectors=hybrid?new ChatbotHybridEvalTest():null;
        if(hybrid){
            var embedded=new float[chunks.size()][];
            for(int i=0;i<chunks.size();i++) embedded[i]=vectors.cached(chunks.get(i).text(),false);
            index=new HybridIndex(chunks,embedded);
        } else index=new HybridIndex(chunks,null);
        var qs=questions();
        var candidates=new ArrayList<List<HybridIndex.Chunk>>();
        for(var q:qs) candidates.add(index.candidates(q.text(),hybrid?index.rankByVector(vectors.cached(q.text(),true)):List.of(),CANDIDATES));

        var report=new LinkedHashMap<String,Object>();
        report.put("candidates",(hybrid?"BM25 + vector RRF":"BM25")+" top "+CANDIDATES);
        int recall=0,answerable=0;
        for(int i=0;i<qs.size();i++) if(qs.get(i).answerable()){ answerable++; var q=qs.get(i); if(candidates.get(i).stream().anyMatch(c->q.gold().contains(c.source()))) recall++; }
        report.put("candidateRecall",recall+"/"+answerable);
        var noRerank=new ArrayList<Ranked>();
        for(var list:candidates) noRerank.add(new Ranked(list.stream().map(HybridIndex.Chunk::source).toList(),List.of(),0));
        report.put("withoutRerank",metrics(qs,noRerank));

        int threads=Integer.parseInt(System.getenv().getOrDefault("RERANK_THREADS","4"));
        int maxTokens=Integer.parseInt(System.getenv().getOrDefault("RERANK_MAX_TOKENS","512"));
        report.put("threads",threads); report.put("maxTokens",maxTokens);
        var models=new LinkedHashMap<String,Object>();
        for(String dir:System.getenv("RERANK_MODELS").split(File.pathSeparator)){
            Path path=Path.of(dir.strip());
            try(var model=new CrossEncoder(path,threads,maxTokens)){
                for(int w=0;w<WARMUP;w++) model.score(qs.get(w).text(),candidates.get(w).stream().map(HybridIndex.Chunk::text).toList());
                var ranked=new ArrayList<Ranked>(); var nanos=new ArrayList<Long>();
                for(int i=0;i<qs.size();i++){
                    var list=candidates.get(i);
                    long t=System.nanoTime();
                    double[] s=model.score(qs.get(i).text(),list.stream().map(HybridIndex.Chunk::text).toList());
                    long took=System.nanoTime()-t; nanos.add(took);
                    var order=new ArrayList<Integer>(); for(int k=0;k<list.size();k++) order.add(k);
                    order.sort(Comparator.comparingDouble((Integer k)->s[k]).reversed());
                    ranked.add(new Ranked(order.stream().map(k->list.get(k).source()).toList(),order.stream().map(k->s[k]).toList(),took));
                }
                var m=metrics(qs,ranked);
                m.put("latencyMsP50",String.format("%.0f",percentile(nanos,.5)));
                m.put("latencyMsP95",String.format("%.0f",percentile(nanos,.95)));
                m.put("modelMB",Files.size(path.resolve("model.onnx"))/1_000_000);
                m.put("refusal",threshold(qs,ranked));
                models.put(path.getFileName().toString(),m);
                System.out.println("rerank-eval "+path.getFileName()+" "+m);
            }
        }
        report.put("models",models);
        Path out=Path.of("build/reports/rerank-eval"+(hybrid?"-hybrid":"")+".json");
        Files.createDirectories(out.getParent());
        Files.writeString(out,json.writerWithDefaultPrettyPrinter().writeValueAsString(report));
        System.out.println("rerank-eval report "+report);
    }
}

// Gemini 재정렬: 같은 후보 10개를 Gemini가 0~3점으로 매기고 점수 순(같으면 원래 RRF 순)으로 다시 세운다.
//   GEMINI_RERANK=1, 키는 GEMINI_API_KEY 또는 키만 적은 파일 경로 GEMINI_API_KEY_FILE(저장소 밖에 둔다)
//   RERANK_GEMINI_MODEL(기본 gemini-flash-lite-latest), RERANK_HYBRID=1이면 하이브리드 후보
// 응답은 build/rerank-gemini-cache에 남겨 다시 돌릴 때 API를 부르지 않는다. 결과: build/reports/rerank-gemini*.json
@EnabledIfEnvironmentVariable(named="GEMINI_RERANK",matches="1")
class GeminiRerankEvalTest {
    record Cached(int[] scores,long nanos){}
    @Test void compare() throws Exception {
        var json=new ObjectMapper();
        String key=System.getenv().getOrDefault("GEMINI_API_KEY","");
        String keyFile=System.getenv("GEMINI_API_KEY_FILE");
        if(key.isBlank() && keyFile!=null) key=Files.readString(Path.of(keyFile)).strip();
        if(key.isBlank()) throw new IllegalStateException("Set GEMINI_API_KEY or GEMINI_API_KEY_FILE");
        String model=System.getenv().getOrDefault("RERANK_GEMINI_MODEL","gemini-flash-lite-latest");
        var gemini=new GeminiClient(json,key,model,System.getenv().getOrDefault("CHATBOT_EMBED_MODEL","gemini-embedding-001"));
        List<HybridIndex.Chunk> chunks;
        try(var in=new ClassPathResource("chatbot/public.json").getInputStream()){ chunks=List.of(json.readValue(in,HybridIndex.Chunk[].class)); }
        // RERANK_PG_URL이 있으면 스테이징처럼 청크 벡터를 pgvector(chatbot_chunks)에서 찾는다. 질문만 새로 임베딩한다
        String pgUrl=System.getenv("RERANK_PG_URL");
        boolean pg=pgUrl!=null && !pgUrl.isBlank();
        boolean hybrid=pg || "1".equals(System.getenv("RERANK_HYBRID"));
        var vectors=hybrid?new ChatbotHybridEvalTest():null;
        HybridIndex index;
        org.springframework.jdbc.core.JdbcTemplate db=null;
        var positions=new HashMap<String,Integer>();
        if(pg){
            db=new org.springframework.jdbc.core.JdbcTemplate(new org.springframework.jdbc.datasource.DriverManagerDataSource(
                    pgUrl,System.getenv().getOrDefault("RERANK_PG_USER",""),System.getenv().getOrDefault("RERANK_PG_PASSWORD","")));
            for(int i=0;i<chunks.size();i++){ var c=chunks.get(i); positions.putIfAbsent(ChatbotIndex.hash(gemini.embedModel+"|"+ChatbotIndex.DIMENSIONS+"|"+c.source()+"|"+c.text()),i); }
            index=new HybridIndex(chunks,null);
        } else if(hybrid){
            var embedded=new float[chunks.size()][];
            for(int i=0;i<chunks.size();i++) embedded[i]=vectors.cached(chunks.get(i).text(),false);
            index=new HybridIndex(chunks,embedded);
        } else index=new HybridIndex(chunks,null);
        var qs=RerankEvalTest.questions();
        int pgFound=0;
        var cache=Path.of("build/rerank-gemini-cache"); Files.createDirectories(cache);
        var ranked=new ArrayList<RerankEvalTest.Ranked>(); var nanos=new ArrayList<Long>(); var before=new ArrayList<RerankEvalTest.Ranked>();
        var errors=new ArrayList<String>();
        for(var q:qs){
            List<Integer> semantic=List.of();
            if(hybrid){
                float[] v=null;
                for(int attempt=0;attempt<5 && v==null;attempt++){
                    try { v=vectors.cached(q.text(),true); }
                    catch(IllegalStateException e){ if(!String.valueOf(e.getMessage()).contains("429")) throw e; Thread.sleep(30_000); }
                }
                if(v==null) throw new IllegalStateException("Embedding rate limited");
                if(pg){
                    String literal=ChatbotIndex.literal(v,'[',']');
                    var near=new ArrayList<Integer>();
                    for(String h:db.queryForList("select hash from chatbot_chunks where embedding <=> cast(? as vector) < 1 order by embedding <=> cast(? as vector) limit "+HybridIndex.CANDIDATES,String.class,literal,literal)){
                        Integer i=positions.get(h); if(i!=null){ near.add(i); pgFound++; }
                    }
                    semantic=near;
                } else semantic=index.rankByVector(v);
            }
            var list=index.candidates(q.text(),semantic,RerankEvalTest.CANDIDATES);
            before.add(new RerankEvalTest.Ranked(list.stream().map(HybridIndex.Chunk::source).toList(),List.of(),0));
            var file=cache.resolve(ChatbotIndex.hash(model+"|"+q.text()+"|"+list.stream().map(HybridIndex.Chunk::source).toList())+".json");
            Cached got;
            if(Files.exists(file)) got=json.readValue(file.toFile(),Cached.class);
            else {
                int[] s=null; long took=0; String last=null;
                for(int attempt=0;attempt<4 && s==null;attempt++){
                    try { long t=System.nanoTime(); s=gemini.rerank(q.text(),list); took=System.nanoTime()-t; }
                    catch(Exception e){
                        last=e.getClass().getSimpleName()+": "+e.getMessage();
                        System.out.println("rerank-gemini "+q.id()+" attempt "+(attempt+1)+" failed: "+last);
                        Thread.sleep(String.valueOf(e.getMessage()).contains("429")?30_000:5_000);
                    }
                }
                Thread.sleep(4_500);
                if(s==null){
                    // 실패한 질문은 원래 순서로 두고 따로 센다(캐시에 남기지 않아 다음 실행 때 다시 묻는다)
                    errors.add(q.id()+" "+last);
                    if(errors.size()>=3 && nanos.isEmpty()){
                        // 처음부터 계속 실패하면 키나 요청 형식 문제다. 이유만 남기고 멈춘다
                        Path out=Path.of("build/reports/rerank-gemini"+(pg?"-pgvector":hybrid?"-hybrid":"")+"-"+model+".json");
                        Files.createDirectories(out.getParent());
                        Files.writeString(out,json.writerWithDefaultPrettyPrinter().writeValueAsString(Map.of("model",model,"aborted",true,"errors",errors)));
                        return;
                    }
                    s=new int[list.size()];
                    for(int k=0;k<s.length;k++) s[k]=3-Math.min(3,k);
                    got=new Cached(s,-1);
                } else {
                    got=new Cached(s,took);
                    json.writeValue(file.toFile(),got);
                }
            }
            if(got.nanos()>=0) nanos.add(got.nanos());
            var order=new ArrayList<Integer>(); for(int k=0;k<list.size();k++) order.add(k);
            order.sort(Comparator.comparingInt((Integer k)->-got.scores()[k]));
            ranked.add(new RerankEvalTest.Ranked(order.stream().map(k->list.get(k).source()).toList(),order.stream().map(k->got.scores()[k]/3.0).toList(),got.nanos()));
        }
        var report=new LinkedHashMap<String,Object>();
        report.put("candidates",(pg?"BM25 + pgvector RRF":hybrid?"BM25 + vector RRF":"BM25")+" top "+RerankEvalTest.CANDIDATES);
        if(pg) report.put("pgvectorMatches",pgFound+" (질문 113개 x 최대 20개)");
        report.put("model",model);
        report.put("withoutRerank",RerankEvalTest.metrics(qs,before));
        var m=RerankEvalTest.metrics(qs,ranked);
        if(!nanos.isEmpty()){
            m.put("latencyMsP50",String.format("%.0f",RerankEvalTest.percentile(nanos,.5)));
            m.put("latencyMsP95",String.format("%.0f",RerankEvalTest.percentile(nanos,.95)));
        }
        m.put("errors",errors.size()+"/"+qs.size());
        if(!errors.isEmpty()) m.put("errorSamples",errors.subList(0,Math.min(5,errors.size())));
        m.put("refusal",RerankEvalTest.threshold(qs,ranked));
        report.put("gemini",m);
        Path out=Path.of("build/reports/rerank-gemini"+(pg?"-pgvector":hybrid?"-hybrid":"")+"-"+model+".json");
        Files.createDirectories(out.getParent());
        Files.writeString(out,json.writerWithDefaultPrettyPrinter().writeValueAsString(report));
        System.out.println("rerank-gemini "+report);
    }
}
