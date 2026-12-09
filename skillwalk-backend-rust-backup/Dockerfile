FROM rust:1.84-bookworm AS builder
WORKDIR /app

COPY Cargo.toml Cargo.lock* ./
RUN mkdir -p src && echo "fn main() {}" > src/main.rs && cargo build --release || true

COPY src ./src
COPY migrations ./migrations
RUN touch src/main.rs && cargo build --release

FROM debian:bookworm-slim AS runtime
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libssl3 curl && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 10001 skillwalk && mkdir -p /app/uploads && chown -R skillwalk:skillwalk /app

COPY --from=builder /app/target/release/skillwalk-backend /usr/local/bin/skillwalk-backend
COPY --from=builder /app/migrations /app/migrations

USER skillwalk
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:8080/health || exit 1

CMD ["skillwalk-backend"]
