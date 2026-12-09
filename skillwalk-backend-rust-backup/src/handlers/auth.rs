use axum::{extract::State, http::StatusCode, Json};
use axum_extra::extract::{
    cookie::{Cookie, SameSite},
    CookieJar,
};
use chrono::Utc;
use sqlx::PgPool;
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::{
        decode_refresh_token, generate_csrf_token, hash_password, issue_access_token,
        issue_refresh_token, load_authenticated_admin, sha256_hex, verify_password,
        AuthenticatedAdmin, ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME,
    },
    dto::{AuthUserDto, ChangePasswordRequest, LoginRequest},
    errors::{AppError, AppResult},
    middleware::record_audit_log,
    state::AppState,
    utils::ApiResponse,
};

fn build_auth_cookies(
    state: &AppState,
    access: String,
    refresh: String,
    csrf: String,
) -> (Cookie<'static>, Cookie<'static>, Cookie<'static>) {
    let mut access_cookie = Cookie::new(ACCESS_COOKIE_NAME, access);
    access_cookie.set_http_only(true);
    access_cookie.set_path("/");
    access_cookie.set_same_site(SameSite::Lax);
    access_cookie.set_secure(state.config.cookie_secure);
    access_cookie.set_max_age(time_duration_minutes(state.config.jwt_access_ttl_minutes));

    let mut refresh_cookie = Cookie::new(REFRESH_COOKIE_NAME, refresh);
    refresh_cookie.set_http_only(true);
    refresh_cookie.set_path("/");
    refresh_cookie.set_same_site(SameSite::Lax);
    refresh_cookie.set_secure(state.config.cookie_secure);
    refresh_cookie.set_max_age(time_duration_days(state.config.jwt_refresh_ttl_days));

    let mut csrf_cookie = Cookie::new(CSRF_COOKIE_NAME, csrf);
    csrf_cookie.set_http_only(false);
    csrf_cookie.set_path("/");
    csrf_cookie.set_same_site(SameSite::Lax);
    csrf_cookie.set_secure(state.config.cookie_secure);
    csrf_cookie.set_max_age(time_duration_days(state.config.jwt_refresh_ttl_days));

    if let Some(ref domain) = state.config.cookie_domain {
        access_cookie.set_domain(domain.clone());
        refresh_cookie.set_domain(domain.clone());
        csrf_cookie.set_domain(domain.clone());
    }

    (access_cookie, refresh_cookie, csrf_cookie)
}

fn time_duration_minutes(mins: i64) -> time::Duration {
    time::Duration::minutes(mins)
}

fn time_duration_days(days: i64) -> time::Duration {
    time::Duration::days(days)
}

async fn build_user_dto(pool: &PgPool, auth: &AuthenticatedAdmin, csrf: String) -> AppResult<AuthUserDto> {
    let role_name: String = sqlx::query_scalar("SELECT name FROM roles WHERE id = $1")
        .bind(auth.role_id)
        .fetch_one(pool)
        .await?;

    Ok(AuthUserDto {
        id: auth.user_id,
        email: auth.email.clone(),
        full_name: auth.full_name.clone(),
        role_code: auth.role_code.clone(),
        role_name,
        permissions: auth.permissions.clone(),
        csrf_token: csrf,
    })
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/login",
    request_body = LoginRequest,
    responses(
        (status = 200, description = "Authenticated admin user"),
        (status = 401, description = "Invalid credentials")
    ),
    tag = "Auth"
)]
pub async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(payload): Json<LoginRequest>,
) -> AppResult<(CookieJar, Json<ApiResponse<AuthUserDto>>)> {
    payload.validate()?;

    let email = payload.email.trim().to_lowercase();
    let row = sqlx::query_as::<_, (Uuid, String, bool)>(
        "SELECT id, password_hash, is_active FROM admin_users WHERE LOWER(email) = $1 AND deleted_at IS NULL",
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Invalid email or password".to_string()))?;

    if !row.2 {
        return Err(AppError::Forbidden("Your administrator account is inactive".to_string()));
    }

    if !verify_password(&payload.password, &row.1) {
        return Err(AppError::Unauthorized("Invalid email or password".to_string()));
    }

    let admin = load_authenticated_admin(&state.db, row.0).await?;
    let access = issue_access_token(&state.config, admin.user_id, &admin.email, &admin.role_code)?;
    let jti = Uuid::new_v4();
    let (refresh, expires_at) = issue_refresh_token(&state.config, admin.user_id, jti)?;
    let csrf = generate_csrf_token();

    sqlx::query(
        "INSERT INTO refresh_tokens (id, admin_user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
    )
    .bind(jti)
    .bind(admin.user_id)
    .bind(sha256_hex(&refresh))
    .bind(expires_at)
    .execute(&state.db)
    .await?;

    sqlx::query("UPDATE admin_users SET last_login_at = NOW() WHERE id = $1")
        .bind(admin.user_id)
        .execute(&state.db)
        .await?;

    record_audit_log(
        &state.db,
        Some(admin.user_id),
        Some(&admin.email),
        "auth.login",
        "admin_user",
        Some(admin.user_id),
        serde_json::json!({"role": admin.role_code}),
    )
    .await;

    let (c1, c2, c3) = build_auth_cookies(&state, access, refresh, csrf.clone());
    let dto = build_user_dto(&state.db, &admin, csrf).await?;

    Ok((jar.add(c1).add(c2).add(c3), Json(ApiResponse::ok(dto))))
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/refresh",
    responses(
        (status = 200, description = "Session refreshed"),
        (status = 401, description = "Invalid refresh token")
    ),
    tag = "Auth"
)]
pub async fn refresh_session(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<(CookieJar, Json<ApiResponse<AuthUserDto>>)> {
    let raw_refresh = jar
        .get(REFRESH_COOKIE_NAME)
        .map(|c| c.value().to_string())
        .ok_or_else(|| AppError::Unauthorized("Refresh token missing".to_string()))?;

    let claims = decode_refresh_token(&state.config, &raw_refresh)?;
    let token_hash = sha256_hex(&raw_refresh);

    let stored = sqlx::query_as::<_, (Uuid, Option<chrono::DateTime<Utc>>, chrono::DateTime<Utc>)>(
        "SELECT id, revoked_at, expires_at FROM refresh_tokens WHERE id = $1 AND token_hash = $2",
    )
    .bind(claims.jti)
    .bind(&token_hash)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Session not found".to_string()))?;

    if stored.1.is_some() || stored.2 < Utc::now() {
        return Err(AppError::Unauthorized("Session expired or revoked".to_string()));
    }

    // Rotate refresh token
    sqlx::query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1")
        .bind(stored.0)
        .execute(&state.db)
        .await?;

    let admin = load_authenticated_admin(&state.db, claims.sub).await?;
    let access = issue_access_token(&state.config, admin.user_id, &admin.email, &admin.role_code)?;
    let new_jti = Uuid::new_v4();
    let (new_refresh, expires_at) = issue_refresh_token(&state.config, admin.user_id, new_jti)?;
    let csrf = generate_csrf_token();

    sqlx::query(
        "INSERT INTO refresh_tokens (id, admin_user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
    )
    .bind(new_jti)
    .bind(admin.user_id)
    .bind(sha256_hex(&new_refresh))
    .bind(expires_at)
    .execute(&state.db)
    .await?;

    let (c1, c2, c3) = build_auth_cookies(&state, access, new_refresh, csrf.clone());
    let dto = build_user_dto(&state.db, &admin, csrf).await?;
    Ok((jar.add(c1).add(c2).add(c3), Json(ApiResponse::ok(dto))))
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/logout",
    responses((status = 200, description = "Logged out")),
    tag = "Auth"
)]
pub async fn logout(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<(CookieJar, Json<ApiResponse<serde_json::Value>>)> {
    if let Some(refresh_cookie) = jar.get(REFRESH_COOKIE_NAME) {
        let token_hash = sha256_hex(refresh_cookie.value());
        let _ = sqlx::query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1")
            .bind(token_hash)
            .execute(&state.db)
            .await;
    }

    let mut c1 = Cookie::from(ACCESS_COOKIE_NAME);
    c1.set_path("/");
    let mut c2 = Cookie::from(REFRESH_COOKIE_NAME);
    c2.set_path("/");
    let mut c3 = Cookie::from(CSRF_COOKIE_NAME);
    c3.set_path("/");

    Ok((
        jar.remove(c1).remove(c2).remove(c3),
        Json(ApiResponse::with_message(serde_json::json!({"logged_out": true}), "Signed out successfully")),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/auth/me",
    responses(
        (status = 200, description = "Current authenticated admin"),
        (status = 401, description = "Unauthorized")
    ),
    tag = "Auth"
)]
pub async fn me(
    State(state): State<AppState>,
    jar: CookieJar,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<AuthUserDto>>> {
    let csrf = jar
        .get(CSRF_COOKIE_NAME)
        .map(|c| c.value().to_string())
        .unwrap_or_else(generate_csrf_token);
    let dto = build_user_dto(&state.db, &auth, csrf).await?;
    Ok(Json(ApiResponse::ok(dto)))
}

pub async fn change_password(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<ChangePasswordRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<serde_json::Value>>)> {
    payload.validate()?;

    let current_hash: String =
        sqlx::query_scalar("SELECT password_hash FROM admin_users WHERE id = $1")
            .bind(auth.user_id)
            .fetch_one(&state.db)
            .await?;

    if !verify_password(&payload.current_password, &current_hash) {
        return Err(AppError::BadRequest("Current password is incorrect".to_string()));
    }

    let new_hash = hash_password(&payload.new_password)?;
    sqlx::query("UPDATE admin_users SET password_hash = $2 WHERE id = $1")
        .bind(auth.user_id)
        .bind(new_hash)
        .execute(&state.db)
        .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "auth.change_password",
        "admin_user",
        Some(auth.user_id),
        serde_json::json!({}),
    )
    .await;

    Ok((
        StatusCode::OK,
        Json(ApiResponse::with_message(serde_json::json!({"updated": true}), "Password updated")),
    ))
}
