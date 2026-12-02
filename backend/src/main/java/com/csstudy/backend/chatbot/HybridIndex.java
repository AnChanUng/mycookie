package com.csstudy.backend.chatbot;

import java.util.*;
import java.util.regex.Pattern;

// 쿠키 도우미 자료 검색. BM25(단어 점수)는 메모리에서, 벡터 검색은 pgvector(ChatbotIndex) 또는 메모리(rankByVector)에서
// 각각 상위 20개를 고르고 RRF(순위 역수 합)로 합쳐 서로 다른 출처 5개를 돌려준다.
public final class HybridIndex {
    public record Chunk(String source, String title, String url, String text) {}
    private record Posting(int index, int count) {}
    /** BM25와 벡터 검색에서 각각 RRF에 넣는 상위 후보 수 */
    public static final int CANDIDATES = 20;
    private final List<Chunk> chunks;
    private final Map<String,List<Posting>> postings = new HashMap<>();
    private final int[] lengths;
    private final double average;
    private final float[][] vectors;
    private static final Pattern WORD = Pattern.compile("[가-힣]+|[a-z0-9]+");
    public HybridIndex(List<Chunk> chunks, float[][] vectors) {
        this.chunks = List.copyOf(chunks);
        this.vectors = vectors;
        lengths = new int[chunks.size()];
        for (int i=0; i<chunks.size(); i++) {
            var counts = tokens(chunks.get(i).title()+" "+chunks.get(i).text());
            for (var term : counts.entrySet()) {
                postings.computeIfAbsent(term.getKey(), k -> new ArrayList<>()).add(new Posting(i,term.getValue()));
                lengths[i] += term.getValue();
            }
        }
        average = Arrays.stream(lengths).average().orElse(1);
    }
    private static Map<String,Integer> tokens(String text) {
        var counts = new HashMap<String,Integer>();
        var words = WORD.matcher(text.toLowerCase(Locale.ROOT));
        while (words.find()) {
            String w = words.group();
            if (w.charAt(0) >= '가' && w.length()>1) {
                for (int p=1;p<w.length();p++) counts.merge(w.substring(p-1,p+1),1,Integer::sum);
            } else counts.merge(w,1,Integer::sum);
        }
        return counts;
    }
    private static List<Integer> top(double[] scores) {
        var ranked = new ArrayList<Integer>();
        for (int i=0;i<scores.length;i++) if(scores[i]>0) ranked.add(i);
        ranked.sort(Comparator.comparingDouble((Integer i)->scores[i]).reversed());
        return ranked.size()>CANDIDATES ? List.copyOf(ranked.subList(0,CANDIDATES)) : List.copyOf(ranked);
    }
    private static void fuse(List<Integer> ranked,double[] fused) {
        for(int rank=0;rank<Math.min(CANDIDATES,ranked.size());rank++) fused[ranked.get(rank)] += 1.0/(61+rank);
    }
    /** 메모리에 든 벡터로 뜻이 가까운 순서를 매긴다(pgvector가 없는 DB와 평가용). 벡터는 GeminiClient가 단위 길이로 맞춘다. */
    public List<Integer> rankByVector(float[] query) {
        int n = chunks.size();
        double[] semantic = new double[n];
        for(int i=0;i<n;i++) {
            if(vectors==null || vectors[i]==null) continue;
            for(int j=0;j<query.length;j++) semantic[i]+=query[j]*vectors[i][j];
        }
        return top(semantic);
    }
    public List<Chunk> search(String question,float[] query) {
        return search(question, query==null ? List.of() : rankByVector(query));
    }
    /** semanticRanked: 뜻이 가까운 순서의 조각 번호(pgvector 또는 rankByVector). 비어 있으면 BM25만 쓴다. */
    public List<Chunk> search(String question,List<Integer> semanticRanked) {
        return candidates(question,semanticRanked,5);
    }
    /** RRF 순위대로 출처가 서로 다른 조각을 limit개까지(재정렬 후보로도 쓴다). */
    public List<Chunk> candidates(String question,List<Integer> semanticRanked,int limit) {
        int n = chunks.size();
        double[] bm = new double[n], fused = new double[n];
        for (String term : tokens(question).keySet()) {
            var list = postings.get(term);
            if(list==null) continue;
            double idf = Math.log1p((n-list.size()+0.5)/(list.size()+0.5));
            for(var p:list) bm[p.index] += idf*p.count*2.2/(p.count+1.2*(0.25+0.75*lengths[p.index]/average));
        }
        fuse(top(bm),fused);
        fuse(semanticRanked,fused);
        var ranked = new ArrayList<Integer>();
        for(int i=0;i<n;i++) if(fused[i]>0) ranked.add(i);
        ranked.sort(Comparator.comparingDouble((Integer i)->fused[i]).reversed());
        var sources = new LinkedHashMap<String,Chunk>();
        for(int i:ranked) {
            Chunk chunk = chunks.get(i);
            sources.putIfAbsent(chunk.source(),chunk);
            if(sources.size()==limit) break;
        }
        return List.copyOf(sources.values());
    }
}
