use std::net::SocketAddr;
use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use skillwalk_backend::{
    auth::bootstrap_super_admin_if_needed,
    config::AppConfig,
    middleware::RateLimiter,
    routes::build_router,
    state::AppState,
};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "skillwalk_backend=info,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = AppConfig::from_env().map_err(|e| anyhow::anyhow!(e))?;

    tokio::fs::create_dir_all(&config.upload_dir).await?;

    let pool = PgPoolOptions::new()
        .max_connections(config.database_max_connections)
        .connect(&config.database_url)
        .await?;

    tracing::info!("Running PostgreSQL database migrations...");
    sqlx::migrate!("./migrations").run(&pool).await?;

    bootstrap_super_admin_if_needed(&pool, &config).await?;

    let state = AppState {
        db: pool,
        config: config.clone(),
        rate_limiter: RateLimiter::new(40, 60),
    };

    let app = build_router(state);
    let addr: SocketAddr = format!("{}:{}", config.host, config.port).parse()?;
    tracing::info!(%addr, "Skillwalk Rust API listening");

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await?;

    Ok(())
}
