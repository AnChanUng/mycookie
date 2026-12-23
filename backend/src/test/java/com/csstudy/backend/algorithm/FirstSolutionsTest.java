package com.csstudy.backend.algorithm;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.zip.GZIPOutputStream;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("test")
class FirstSolutionsTest {

    @Autowired AlgorithmProblemRepository problems;
    @Autowired AlgorithmSolutionRepository solutions;
    private final StudyNotifier notifier = mock(StudyNotifier.class);
    private FakeNotion notion;
    private AlgorithmStudy study;

    @BeforeEach
    void setUp() throws Exception {
        solutions.deleteAll();
        problems.deleteAll();
        notion = new FakeNotion();
        study = new AlgorithmStudy(new NotionClient(notion.url(), "key", Duration.ZERO), problems, solutions, notifier, "problems", "", "", Clock.fixed(notion.now, ZoneOffset.UTC));
    }

    @AfterEach
    void close() { study.stop(); notion.close(); }

    private static byte[] lock(String json, String key) throws Exception {
        ByteArrayOutputStream zipped = new ByteArrayOutputStream();
        try (GZIPOutputStream out = new GZIPOutputStream(zipped)) { out.write(json.getBytes(StandardCharsets.UTF_8)); }
        byte[] iv = new byte[12];
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, FirstSolutions.secret(key), new GCMParameterSpec(128, iv));
        ByteArrayOutputStream file = new ByteArrayOutputStream();
        file.write(iv);
        file.write(cipher.doFinal(zipped.toByteArray()));
        return file.toByteArray();
    }

    @Test
    void 문제를_읽은_뒤_한_번_채우고_이미_있는_풀이는_그대로_두며_알리지_않는다() throws Exception {
        String one = notion.problem("치킨", "week2", null), two = notion.problem("토마토", "week2", null);
        String row = "{\"problemId\":\"%s\",\"member\":\"%s\",\"strategy\":\"\",\"codes\":[{\"language\":\"java\",\"text\":\"%s\"}],\"retro\":\"회고\"}";
        byte[] file = lock("{\"rows\":[" + row.formatted(one, "가", "class A {}") + "," + row.formatted(two, "나", "class B {}") + "],\"sources\":\"가=o/r\",\"starts\":{\"가\":2}}", "AB-12");
        FirstSolutions first = new FirstSolutions(study, " ab12 ", file);
        assertThat(first.sources()).isEqualTo("가=o/r");

        first.fill();
        assertThat(first.done()).isFalse();
        assertThat(solutions.count()).isZero();
        study.sync();
        first.fill();
        assertThat(first.done()).isTrue();
        assertThat(study.overview().members()).containsExactly("가", "나");
        assertThat(study.overview().starts()).isEqualTo(java.util.Map.of("가", 2));
        AlgorithmStudy.Solution mine = study.detail(one).solutions().get(0);
        study.save(one, new AlgorithmStudy.Edit("가", mine.codes().get(0).id(), "class Mine {}", "java", null, mine.base()));

        new FirstSolutions(study, "ab12", file).fill(); // 다시 켜도 고친 코드가 남는다
        assertThat(solutions.count()).isEqualTo(2);
        assertThat(study.detail(one).solutions().get(0).codes().get(0).text()).isEqualTo("class Mine {}");
        verify(notifier, never()).solved(any(), any(), anyInt(), anyInt());
    }

    @Test
    void 번호가_다르거나_파일이_깨지면_채우지_않고_넘어간다() throws Exception {
        notion.problem("치킨", "week2", null);
        study.sync();
        for (byte[] file : new byte[][]{lock("{\"rows\":[]}", "other"), {1, 2, 3}}) {
            FirstSolutions first = new FirstSolutions(study, "ab12", file);
            first.fill();
            assertThat(first.done()).isTrue();
            assertThat(first.sources()).isEmpty();
        }
        assertThat(solutions.count()).isZero();
    }
}
