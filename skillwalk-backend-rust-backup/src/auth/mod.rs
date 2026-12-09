use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    async_trait,
    extract::FromRequestParts,
    http::{header, request::Parts},
};
use axum_extra::extract::CookieJar;
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use rand_core::{OsRng, RngCore};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    config::AppConfig,
    errors::{AppError, AppResult},
    state::AppState,
};

pub const ACCESS_COOKIE_NAME: &str = "skillwalk_access";
pub const REFRESH_COOKIE_NAME: &str = "skillwalk_refresh";
pub const CSRF_COOKIE_NAME: &str = "skillwalk_csrf";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessClaims {
    pub sub: Uuid,
    pub email: String,
    pub role_code: String,
    pub exp: i64,
    pub iat: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RefreshClaims {
    pub sub: Uuid,
    pub jti: Uuid,
    pub exp: i64,
    pub iat: i64,
}

#[derive(Debug, Clone)]
pub struct AuthenticatedAdmin {
    pub user_id: Uuid,
    pub email: String,
    pub full_name: String,
    pub role_id: Uuid,
    pub role_code: String,
    pub permissions: Vec<String>,
}

impl AuthenticatedAdmin {
    pub fn has_permission(&self, permission: &str) -> bool {
        self.role_code == "super_admin" || self.permissions.iter().any(|p| p == permission)
    }

    pub fn require(&self, permission: &str) -> AppResult<()> {
        if self.has_permission(permission) {
            Ok(())
        } else {
            Err(AppError::Forbidden(format!(
                "Missing required permission: {permission}"
            )))
        }
    }
}

pub fn hash_password(password: &str) -> AppResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("Password hashing failed: {e}")))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub fn sha256_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn generate_csrf_token() -> String {
    let mut bytes = [0u8; 24];
    OsRng.fill_bytes(&mut bytes);
    hex::encode(bytes)
}

pub fn issue_access_token(
    config: &AppConfig,
    user_id: Uuid,
    email: &str,
    role_code: &str,
) -> AppResult<String> {
    let now = Utc::now();
    let exp = now + Duration::minutes(config.jwt_access_ttl_minutes);
    let claims = AccessClaims {
        sub: user_id,
        email: email.to_string(),
        role_code: role_code.to_string(),
        iat: now.timestamp(),
        exp: exp.timestamp(),
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(config.jwt_access_secret.as_bytes()),
    )
    .map_err(|e| AppError::Internal(format!("Failed to sign access token: {e}")))
}

pub fn issue_refresh_token(config: &AppConfig, user_id: Uuid, jti: Uuid) -> AppResult<(String, chrono::DateTime<Utc>)> {
    let now = Utc::now();
    let exp = now + Duration::days(config.jwt_refresh_ttl_days);
    let claims = RefreshClaims {
        sub: user_id,
        jti,
        iat: now.timestamp(),
        exp: exp.timestamp(),
    };
    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(config.jwt_refresh_secret.as_bytes()),
    )
    .map_err(|e| AppError::Internal(format!("Failed to sign refresh token: {e}")))?;
    Ok((token, exp))
}

pub fn decode_access_token(config: &AppConfig, token: &str) -> AppResult<AccessClaims> {
    decode::<AccessClaims>(
        token,
        &DecodingKey::from_secret(config.jwt_access_secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|_| AppError::Unauthorized("Invalid or expired session token".to_string()))
}

pub fn decode_refresh_token(config: &AppConfig, token: &str) -> AppResult<RefreshClaims> {
    decode::<RefreshClaims>(
        token,
        &DecodingKey::from_secret(config.jwt_refresh_secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|_| AppError::Unauthorized("Invalid or expired refresh token".to_string()))
}

#[async_trait]
impl FromRequestParts<AppState> for AuthenticatedAdmin {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let jar = CookieJar::from_headers(&parts.headers);
        let bearer = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .map(|s| s.trim().to_string());

        let token = bearer
            .or_else(|| jar.get(ACCESS_COOKIE_NAME).map(|c| c.value().to_string()))
            .ok_or_else(|| AppError::Unauthorized("Authentication required".to_string()))?;

        // CSRF double-submit check for state-changing requests authenticated via cookie
        let method = &parts.method;
        let is_mutating = matches!(
            *method,
            axum::http::Method::POST
                | axum::http::Method::PUT
                | axum::http::Method::PATCH
                | axum::http::Method::DELETE
        );
        let used_cookie = parts.headers.get(header::AUTHORIZATION).is_none();
        if is_mutating && used_cookie {
            if let Some(csrf_cookie) = jar.get(CSRF_COOKIE_NAME).map(|c| c.value()) {
                let csrf_header = parts
                    .headers
                    .get("x-csrf-token")
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("");
                if csrf_cookie.is_empty() || csrf_cookie != csrf_header {
                    return Err(AppError::Forbidden("Invalid or missing CSRF token".to_string()));
                }
            }
        }

        let claims = decode_access_token(&state.config, &token)?;
        load_authenticated_admin(&state.db, claims.sub).await
    }
}

pub async fn load_authenticated_admin(pool: &PgPool, user_id: Uuid) -> AppResult<AuthenticatedAdmin> {
    let row = sqlx::query_as::<_, (Uuid, String, String, Uuid, String, bool)>(
        r#"
        SELECT u.id, u.email, u.full_name, u.role_id, r.code, u.is_active
        FROM admin_users u
        JOIN roles r ON r.id = u.role_id
        WHERE u.id = $1 AND u.deleted_at IS NULL
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Account not found".to_string()))?;

    if !row.5 {
        return Err(AppError::Forbidden("This administrator account is disabled".to_string()));
    }

    let permissions = sqlx::query_scalar::<_, String>(
        r#"
        SELECT p.code
        FROM role_permissions rp
        JOIN permissions p ON p.id = rp.permission_id
        WHERE rp.role_id = $1
        ORDER BY p.code ASC
        "#,
    )
    .bind(row.3)
    .fetch_all(pool)
    .await?;

    Ok(AuthenticatedAdmin {
        user_id: row.0,
        email: row.1,
        full_name: row.2,
        role_id: row.3,
        role_code: row.4,
        permissions,
    })
}

pub async fn bootstrap_super_admin_if_needed(pool: &PgPool, config: &AppConfig) -> AppResult<()> {
    let existing_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM admin_users WHERE deleted_at IS NULL")
        .fetch_one(pool)
        .await?;

    if existing_count > 0 {
        return Ok(());
    }

    let (Some(email), Some(password)) = (&config.bootstrap_admin_email, &config.bootstrap_admin_password) else {
        tracing::warn!("No admin_users exist and BOOTSTRAP_ADMIN_EMAIL/PASSWORD are not set.");
        return Ok(());
    };

    let role_id: Uuid = sqlx::query_scalar("SELECT id FROM roles WHERE code = 'super_admin'")
        .fetch_one(pool)
        .await?;

    let password_hash = hash_password(password)?;
    sqlx::query(
        r#"
        INSERT INTO admin_users (role_id, full_name, email, password_hash, is_active)
        VALUES ($1, $2, $3, $4, TRUE)
        "#,
    )
    .bind(role_id)
    .bind(&config.bootstrap_admin_name)
    .bind(email.trim().to_lowercase())
    .bind(password_hash)
    .execute(pool)
    .await?;

    tracing::info!(email = %email, "Bootstrapped initial Skillwalk Super Admin account");
    Ok(())
}
