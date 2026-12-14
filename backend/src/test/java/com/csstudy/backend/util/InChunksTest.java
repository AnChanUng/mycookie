package com.csstudy.backend.util;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class InChunksTest {

    @Test
    void 매개변수_한도를_넘는_값도_나눠서_모두_조회한다() {
        List<Integer> ids = IntStream.rangeClosed(1, 70_000).boxed().toList();
        List<Integer> sizes = new ArrayList<>();

        List<Integer> out = InChunks.query(ids, chunk -> { sizes.add(chunk.size()); return chunk; });

        assertThat(out).hasSize(70_000).containsExactlyElementsOf(ids);
        assertThat(sizes).allMatch(size -> size <= InChunks.SIZE).hasSize(7);
    }

    @Test
    void 값이_없으면_조회하지_않는다() {
        List<Integer> calls = new ArrayList<>();
        assertThat(InChunks.query(List.<Integer>of(), chunk -> { calls.add(1); return chunk; })).isEmpty();
        assertThat(calls).isEmpty();
    }
}
