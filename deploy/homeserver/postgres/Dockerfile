# 홈서버 PostgreSQL: 공식 postgres:18-alpine에 pgvector(의미 검색용 벡터 확장)만 더한다.
# 같은 Alpine(musl) 위라 문자열 정렬 규칙이 바뀌지 않아 기존 데이터와 인덱스를 그대로 쓴다.
# 빌드만 하고 받침 도구는 지워 이미지 크기와 메모리는 공식 이미지와 거의 같다(docs/search.md "의미 검색")
FROM postgres:18-alpine
ARG PGVECTOR_VERSION=0.8.7
RUN apk add --no-cache --virtual .build-deps build-base git \
 && git clone --branch "v${PGVECTOR_VERSION}" --depth 1 https://github.com/pgvector/pgvector.git /tmp/pgvector \
 && cd /tmp/pgvector \
 && make OPTFLAGS="" with_llvm=no \
 && make install with_llvm=no \
 && cd / && rm -rf /tmp/pgvector \
 && apk del .build-deps
