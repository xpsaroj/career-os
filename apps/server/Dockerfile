# syntax=docker/dockerfile:1
FROM rust:1.100.1-alpine3.25 AS base
RUN apk add --no-cache --upgrade 'busybox>=1.38.0-r13' busybox-binsh ssl_client musl-dev ca-certificates cmake g++ make
WORKDIR /app
COPY Cargo.toml Cargo.lock ./

# Reuse verified downloads across dev and release builds and after interrupted fetches.
RUN --mount=type=cache,id=careeros-registry,target=/tmp/cargo,sharing=locked \
    mkdir src && echo 'fn main() {}' > src/main.rs && \
    CARGO_HOME=/tmp/cargo cargo fetch --locked --target "$(rustc -vV | sed -n 's/^host: //p')" && \
    cp -a /tmp/cargo/registry "$CARGO_HOME/"

FROM base AS dependencies
ENV CARGO_PROFILE_DEV_DEBUG=0
RUN cargo build --frozen && rm src/main.rs

FROM dependencies AS dev
COPY build.rs ./
COPY migrations ./migrations
COPY src ./src
RUN cargo build --frozen
EXPOSE 8080
CMD ["cargo", "run", "--frozen"]

FROM base AS build
COPY build.rs ./
COPY migrations ./migrations
COPY src ./src
RUN --mount=type=cache,id=careeros-release,target=/app/target \
    cargo build --release --frozen && cp target/release/careeros-server /careeros-server

FROM alpine:3.25.1 AS production
RUN apk add --no-cache --upgrade 'busybox>=1.38.0-r13' busybox-binsh ssl_client ca-certificates
COPY --from=build /careeros-server /usr/local/bin/careeros-server
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["careeros-server"]
