plugins {
    // 컴퓨터에 Java 17이 없을 때 toolchain이 쓸 JDK를 찾아 내려받는다
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

rootProject.name = "cs-study-backend"
