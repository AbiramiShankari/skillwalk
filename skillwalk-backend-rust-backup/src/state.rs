use sqlx::PgPool;

use crate::{config::AppConfig, middleware::RateLimiter};

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub config: AppConfig,
    pub rate_limiter: RateLimiter,
}
