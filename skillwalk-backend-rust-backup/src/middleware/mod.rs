use axum::{
    extract::{ConnectInfo, Request, State},
    middleware::Next,
    response::Response,
};
use serde_json::Value;
use sqlx::PgPool;
use std::{
    collections::HashMap,
    net::SocketAddr,
    sync::Arc,
    time::{Duration, Instant},
};
use tokio::sync::Mutex;
use uuid::Uuid;

use crate::{errors::AppError, state::AppState};

#[derive(Clone)]
pub struct RateLimiter {
    buckets: Arc<Mutex<HashMap<String, Vec<Instant>>>>,
    max_requests: usize,
    window: Duration,
}

impl RateLimiter {
    pub fn new(max_requests: usize, window_secs: u64) -> Self {
        Self {
            buckets: Arc::new(Mutex::new(HashMap::new())),
            max_requests,
            window: Duration::from_secs(window_secs),
        }
    }

    pub async fn check(&self, key: &str) -> bool {
        let now = Instant::now();
        let mut guard = self.buckets.lock().await;
        let entries = guard.entry(key.to_string()).or_default();
        entries.retain(|ts| now.duration_since(*ts) < self.window);
        if entries.len() >= self.max_requests {
            false
        } else {
            entries.push(now);
            true
        }
    }
}

pub async fn rate_limit_sensitive(
    State(state): State<AppState>,
    req: Request,
    next: Next,
) -> Result<Response, AppError> {
    let ip = req
        .headers()
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split(',').next())
        .map(|s| s.trim().to_string())
        .or_else(|| {
            req.extensions()
                .get::<ConnectInfo<SocketAddr>>()
                .map(|c| c.0.ip().to_string())
        })
        .unwrap_or_else(|| "unknown".to_string());

    let key = format!("{}:{}", req.uri().path(), ip);
    if !state.rate_limiter.check(&key).await {
        return Err(AppError::TooManyRequests);
    }

    Ok(next.run(req).await)
}

pub async fn record_audit_log(
    pool: &PgPool,
    actor_id: Option<Uuid>,
    actor_email: Option<&str>,
    action: &str,
    entity_type: &str,
    entity_id: Option<Uuid>,
    details: Value,
) {
    let res = sqlx::query(
        r#"
        INSERT INTO audit_logs (actor_id, actor_email, action, entity_type, entity_id, details)
        VALUES ($1, $2, $3, $4, $5, $6)
        "#,
    )
    .bind(actor_id)
    .bind(actor_email)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id)
    .bind(details)
    .execute(pool)
    .await;

    if let Err(err) = res {
        tracing::warn!(error = ?err, action, entity_type, "Failed to persist audit log");
    }
}

pub async fn trigger_frontend_revalidation(state: &AppState, tags: &[&str]) {
    let (Some(url), Some(secret)) = (
        &state.config.frontend_revalidate_url,
        &state.config.frontend_revalidate_secret,
    ) else {
        return;
    };

    let payload = serde_json::json!({
        "tags": tags,
        "secret": secret
    });

    // Fire-and-forget notification via tokio::spawn so admin mutations never fail if frontend is restarting
    let url = url.clone();
    tokio::spawn(async move {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(3))
            .build();
        if let Ok(client) = client {
            let _ = client.post(&url).json(&payload).send().await;
        }
    });
}
