FROM eclipse-temurin:17-jdk-alpine AS build
WORKDIR /app
COPY gradlew .
COPY gradle gradle
COPY build.gradle.kts .
COPY settings.gradle.kts .
COPY gradle.properties .
RUN chmod +x gradlew
# 라이브러리를 소스보다 먼저 받아 둔다. build.gradle.kts가 그대로면 이 층을 재사용해서 배포마다 수백 MB를 다시 받지 않는다
# 홈서버(메모리 8GB)에서 운영 컨테이너가 도는 중에 빌드하므로 Gradle 메모리를 줄이고 작업도 하나씩 돌린다.
# gradle.properties의 1GB(개발 PC용)를 이 빌드에서만 덮어쓴다. docker build에는 mem_limit이 걸리지 않는다
ENV GRADLE_BUILD_OPTS="--no-daemon --max-workers=1 -Dorg.gradle.parallel=false"
ENV ORG_GRADLE_JVMARGS="-Xmx640m -XX:MaxMetaspaceSize=320m -XX:+UseSerialGC -Dfile.encoding=UTF-8"
RUN ./gradlew dependencies $GRADLE_BUILD_OPTS "-Dorg.gradle.jvmargs=$ORG_GRADLE_JVMARGS" > /dev/null
COPY src src
RUN ./gradlew bootJar $GRADLE_BUILD_OPTS "-Dorg.gradle.jvmargs=$ORG_GRADLE_JVMARGS"

# 코딩 문제 채점(JavaRunner)이 서버에서 자바를 컴파일하므로 실행 이미지도 JDK를 쓴다
FROM eclipse-temurin:17-jdk-alpine
ENV LANG=ko_KR.UTF-8
ENV LC_ALL=ko_KR.UTF-8
ENV JAVA_TOOL_OPTIONS="-Dfile.encoding=UTF-8"
WORKDIR /app
COPY --from=build /app/build/libs/*.jar app.jar
COPY src/main/resources/content content
EXPOSE 8080
COPY entrypoint.sh .
RUN chmod +x entrypoint.sh
# 제출 코드를 채점하는 서버라 root로 돌리지 않는다. 쓰는 곳은 임시 폴더(/tmp)뿐이다
RUN addgroup -S app && adduser -S -G app -H app
USER app
ENTRYPOINT ["./entrypoint.sh"]
