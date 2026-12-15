package com.csstudy.backend.util;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.function.Function;

/**
 * 아주 많은 값을 {@code IN (...)} 조회에 넘길 때 나눠서 부른다.
 * PostgreSQL은 한 쿼리에 매개변수를 65,535개까지만 받아서, 그보다 많으면 쿼리가 실패한다.
 */
public final class InChunks {
    public static final int SIZE = 10_000;

    private InChunks() {}

    public static <T, R> List<R> query(Collection<T> values, Function<List<T>, ? extends Iterable<R>> query) {
        List<T> all = values instanceof List<T> list ? list : new ArrayList<>(values);
        List<R> out = new ArrayList<>();
        for (int from = 0; from < all.size(); from += SIZE) {
            query.apply(all.subList(from, Math.min(from + SIZE, all.size()))).forEach(out::add);
        }
        return out;
    }
}
