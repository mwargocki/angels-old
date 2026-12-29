# syntax=docker/dockerfile:1
#
# Dwa etapy: pierwszy buduje jar razem z frontendem (Gradle sam pobiera Node i pnpm), drugi uruchamia go na samym JRE.
# Na maszynie wystarczy Docker: nie trzeba instalować JDK, Node ani pnpm.

FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew --no-daemon :apps:api:bootJar

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 --home-dir /app angels \
    && mkdir -p /app /data \
    && chown angels /data
COPY --from=build /src/apps/api/build/libs/angels.jar /app/angels.jar

# W kontenerze trzeba nasłuchiwać na wszystkich interfejsach. Dane (baza, zdjęcia i plik kont) docker-compose montuje z ./data.
ENV HOST=0.0.0.0 \
    PORT=8080 \
    DATA_DIR=/data
VOLUME /data
EXPOSE 8080
USER angels
WORKDIR /app
ENTRYPOINT ["java", "-jar", "/app/angels.jar"]
