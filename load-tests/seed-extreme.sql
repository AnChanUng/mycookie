-- 극한 규모 가상 데이터: 문제 2,000만 개, 사용자 100만 명.
-- 로컬 loadtest 프로필 서버가 스키마를 만든 뒤 로컬 cs_study_k6 DB에만 넣는다. 실제 계정이나 운영 데이터는 쓰지 않는다.
--   psql -h 127.0.0.1 -p 55432 -U postgres -d cs_study_k6 -f load-tests/seed-extreme.sql
-- 규모는 psql 변수로 바꿀 수 있다: -v questions=20000000 -v users=1000000 -v active=100000
-- 문제는 100만 개씩 나눠 넣고 묶음마다 커밋한다(로컬 PC 기준 수십 분이 걸린다)
\set ON_ERROR_STOP on
\if :{?questions} \else \set questions 20000000 \endif
\if :{?users} \else \set users 1000000 \endif
\if :{?active} \else \set active 100000 \endif

DO $$ BEGIN
  IF current_database() <> 'cs_study_k6' OR inet_server_addr() <> '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Load fixtures require the local cs_study_k6 database';
  END IF;
END $$;

\timing on

-- 문제: 과목 11개에 고르게 나눈다. 제목, 본문, 답은 실제 문제와 비슷한 길이(약 400바이트)로 만든다
CREATE OR REPLACE PROCEDURE k6_seed_questions(total bigint, batch bigint) LANGUAGE plpgsql AS $$
DECLARE done bigint := 0; cats bigint[]; n int;
BEGIN
  SELECT array_agg(id ORDER BY id) INTO cats FROM categories;
  n := array_length(cats, 1);
  WHILE done < total LOOP
    INSERT INTO questions (title, content, answer, difficulty, tags, category_id, study_count, is_bookmarked, created_at, updated_at, last_studied_at)
    SELECT 'k6 문제 ' || g || ': ' || md5(g::text),
           repeat('부하 테스트용 문제 본문입니다. ', 4) || md5((g * 7)::text) || md5((g * 13)::text),
           repeat('가상 모범답안 문장입니다. ', 3) || md5((g * 31)::text),
           (ARRAY['BASIC','INTERMEDIATE','ADVANCED'])[1 + g % 3],
           'k6,load',
           cats[1 + g % n],
           (g % 50)::int, false,
           now() - (g % 365 || ' days')::interval, now(),
           CASE WHEN g % 4 = 0 THEN now() - (g % 90 || ' days')::interval END
    FROM generate_series(done + 1, least(done + batch, total)) g;
    done := least(done + batch, total);
    COMMIT;
    RAISE NOTICE 'questions % / %', done, total;
  END LOOP;
END $$;
CALL k6_seed_questions(:questions, 1000000);

-- 사용자 100만 명. 로그인할 수 없는 비밀번호 자리 값을 넣는다(부하 시나리오는 직접 가입한 계정을 쓴다)
INSERT INTO users (nickname, password, password_set, base_tier, created_at)
SELECT 'k6x' || g, '!k6-no-login', false, 'BRONZE', now() - (g % 700 || ' days')::interval
FROM generate_series(1, :users) g
ON CONFLICT DO NOTHING;

-- 순위표: 사용자마다 기기 하나와 푼 문제 수, 닉네임
INSERT INTO visitor_solved (visitor_id, user_id, count, updated_at)
SELECT 'k6x-' || substr(u.nickname, 4), u.id, 1 + (u.id * 7919) % 3000, now() - (u.id % 60 || ' days')::interval
FROM users u WHERE u.nickname LIKE 'k6x%'
ON CONFLICT (visitor_id) DO NOTHING;
INSERT INTO visitor_profiles (visitor_id, nickname, updated_at)
SELECT 'k6x-' || substr(u.nickname, 4), u.nickname, now()
FROM users u WHERE u.nickname LIKE 'k6x%'
ON CONFLICT (visitor_id) DO NOTHING;

-- 활동 사용자 일부만 문제집 기록을 가진다(100만 명 모두에게 30개씩 넣으면 수 TB가 된다)
INSERT INTO exam_progress (user_id, company, data, solved_count, updated_at)
SELECT u.id, b, '{"stats":{},"history":[],"updatedAt":0}', 40 + (u.id % 80), now()
FROM (SELECT id FROM users WHERE nickname LIKE 'k6x%' ORDER BY id LIMIT :active) u
CROSS JOIN unnest(ARRAY['ibk','cu','nhfire']) b
ON CONFLICT DO NOTHING;

-- 이용 이벤트 300만 건(30일), 채팅 5만 건
INSERT INTO usage_events (visitor_id, event_type, path, event_day, created_at, device, score, total, seconds)
SELECT 'k6x-' || (1 + g % :users),
       CASE WHEN g % 4 = 0 THEN 'exam' ELSE 'view' END,
       CASE WHEN g % 4 = 0 THEN '/exam/ibk' ELSE '/notes' END,
       (now() AT TIME ZONE 'Asia/Seoul')::date - (g % 30),
       now() - ((g % 30) || ' days')::interval, 'desktop',
       CASE WHEN g % 4 = 0 THEN 20 END, CASE WHEN g % 4 = 0 THEN 30 END, CASE WHEN g % 4 = 0 THEN 180 END
FROM generate_series(1, 3000000) g;
INSERT INTO lounge_messages (visitor_id, client_id, nickname, text, created_at, ip_hash)
SELECT 'k6x-' || (1 + g % :users), 'k6c' || g, 'k6x' || (1 + g % :users), '부하 테스트 채팅 ' || g, now() - (g || ' seconds')::interval, 'k6'
FROM generate_series(1, 50000) g
ON CONFLICT DO NOTHING;

-- 동기화 시나리오가 쓸 로그인 토큰. 비밀번호 가입은 닫혀 있으므로 앞쪽 사용자 1,000명에게 테스트 토큰을 직접 발급한다.
-- 토큰은 'k6tok-번호'이고, 서버처럼 SHA-256 해시만 저장한다
INSERT INTO auth_tokens (token_hash, user_id, created_at)
SELECT encode(sha256(convert_to('k6tok-' || substr(u.nickname, 4), 'UTF8')), 'hex'), u.id, now()
FROM users u WHERE u.nickname LIKE 'k6x%' AND substr(u.nickname, 4)::int <= 1000
ON CONFLICT DO NOTHING;

DROP PROCEDURE k6_seed_questions(bigint, bigint);
ANALYZE;
SELECT (SELECT count(*) FROM questions) AS questions, (SELECT count(*) FROM users) AS users,
       (SELECT count(*) FROM visitor_solved) AS solvers, (SELECT count(*) FROM exam_progress) AS progress_rows,
       pg_size_pretty(pg_database_size('cs_study_k6')) AS db_size;
