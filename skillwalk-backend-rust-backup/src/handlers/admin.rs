use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::{hash_password, AuthenticatedAdmin},
    dto::{
        CreateAdminUserRequest, UpdateAdminUserRequest, UpdateRolePermissionsRequest,
        UpdateSettingRequest,
    },
    errors::{AppError, AppResult},
    middleware::record_audit_log,
    models::{AdminUserSummary, ApplicationSetting, AuditLog, Permission, Role},
    state::AppState,
    utils::{ApiResponse, PaginatedData, PaginationParams},
};

#[derive(Debug, Serialize, ToSchema)]
pub struct RoleWithPermissionsDto {
    pub role: Role,
    pub permission_ids: Vec<Uuid>,
    pub permission_codes: Vec<String>,
}

pub async fn admin_list_users(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<AdminUserSummary>>>> {
    auth.require("users.manage")?;
    let users = sqlx::query_as::<_, AdminUserSummary>(
        r#"
        SELECT u.id, u.role_id, r.code AS role_code, r.name AS role_name,
               u.full_name, u.email, u.phone, u.avatar_url, u.is_active, u.last_login_at, u.created_at
        FROM admin_users u
        JOIN roles r ON r.id = u.role_id
        WHERE u.deleted_at IS NULL
        ORDER BY u.created_at DESC
        "#,
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(users)))
}

pub async fn admin_create_user(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<CreateAdminUserRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<AdminUserSummary>>)> {
    auth.require("users.manage")?;
    payload.validate()?;

    let password_hash = hash_password(&payload.password)?;
    let user_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO admin_users (role_id, full_name, email, password_hash, phone, is_active)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
        "#,
    )
    .bind(payload.role_id)
    .bind(payload.full_name.trim())
    .bind(payload.email.trim().to_lowercase())
    .bind(password_hash)
    .bind(payload.phone.as_deref())
    .bind(payload.is_active.unwrap_or(true))
    .fetch_one(&state.db)
    .await?;

    let summary = sqlx::query_as::<_, AdminUserSummary>(
        r#"
        SELECT u.id, u.role_id, r.code AS role_code, r.name AS role_name,
               u.full_name, u.email, u.phone, u.avatar_url, u.is_active, u.last_login_at, u.created_at
        FROM admin_users u
        JOIN roles r ON r.id = u.role_id
        WHERE u.id = $1
        "#,
    )
    .bind(user_id)
    .fetch_one(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "admin_user.create",
        "admin_user",
        Some(user_id),
        serde_json::json!({"email": summary.email, "role": summary.role_code}),
    )
    .await;

    Ok((StatusCode::CREATED, Json(ApiResponse::ok(summary))))
}

pub async fn admin_update_user(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateAdminUserRequest>,
) -> AppResult<Json<ApiResponse<AdminUserSummary>>> {
    auth.require("users.manage")?;

    if let Some(ref new_pw) = payload.new_password {
        if new_pw.len() < 10 {
            return Err(AppError::BadRequest("Password must be at least 10 characters".to_string()));
        }
        let hashed = hash_password(new_pw)?;
        sqlx::query("UPDATE admin_users SET password_hash = $2 WHERE id = $1")
            .bind(id)
            .bind(hashed)
            .execute(&state.db)
            .await?;
    }

    sqlx::query(
        r#"
        UPDATE admin_users SET
            role_id = COALESCE($2, role_id),
            full_name = COALESCE($3, full_name),
            phone = COALESCE($4, phone),
            is_active = COALESCE($5, is_active)
        WHERE id = $1 AND deleted_at IS NULL
        "#,
    )
    .bind(id)
    .bind(payload.role_id)
    .bind(payload.full_name.as_deref())
    .bind(payload.phone.as_deref())
    .bind(payload.is_active)
    .execute(&state.db)
    .await?;

    let summary = sqlx::query_as::<_, AdminUserSummary>(
        r#"
        SELECT u.id, u.role_id, r.code AS role_code, r.name AS role_name,
               u.full_name, u.email, u.phone, u.avatar_url, u.is_active, u.last_login_at, u.created_at
        FROM admin_users u
        JOIN roles r ON r.id = u.role_id
        WHERE u.id = $1 AND u.deleted_at IS NULL
        "#,
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Admin user not found".to_string()))?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "admin_user.update",
        "admin_user",
        Some(id),
        serde_json::json!({"role": summary.role_code, "is_active": summary.is_active}),
    )
    .await;

    Ok(Json(ApiResponse::ok(summary)))
}

pub async fn admin_list_roles(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<RoleWithPermissionsDto>>>> {
    auth.require("users.manage")?;
    let roles = sqlx::query_as::<_, Role>("SELECT * FROM roles ORDER BY name ASC")
        .fetch_all(&state.db)
        .await?;

    let mut result = Vec::with_capacity(roles.len());
    for role in roles {
        let perms = sqlx::query_as::<_, (Uuid, String)>(
            "SELECT p.id, p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1 ORDER BY p.code ASC",
        )
        .bind(role.id)
        .fetch_all(&state.db)
        .await?;
        result.push(RoleWithPermissionsDto {
            role,
            permission_ids: perms.iter().map(|p| p.0).collect(),
            permission_codes: perms.into_iter().map(|p| p.1).collect(),
        });
    }

    Ok(Json(ApiResponse::ok(result)))
}

pub async fn admin_list_permissions(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<Permission>>>> {
    auth.require("users.manage")?;
    let perms = sqlx::query_as::<_, Permission>("SELECT * FROM permissions ORDER BY module ASC, code ASC")
        .fetch_all(&state.db)
        .await?;
    Ok(Json(ApiResponse::ok(perms)))
}

pub async fn admin_update_role_permissions(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(role_id): Path<Uuid>,
    Json(payload): Json<UpdateRolePermissionsRequest>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("users.manage")?;
    let mut tx = state.db.begin().await?;
    sqlx::query("DELETE FROM role_permissions WHERE role_id = $1")
        .bind(role_id)
        .execute(&mut *tx)
        .await?;

    for perm_id in &payload.permission_ids {
        sqlx::query("INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING")
            .bind(role_id)
            .bind(perm_id)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "role.permissions.update",
        "role",
        Some(role_id),
        serde_json::json!({"count": payload.permission_ids.len()}),
    )
    .await;

    Ok(Json(ApiResponse::with_message(serde_json::json!({"updated": true}), "Role permissions updated")))
}

pub async fn admin_list_settings(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<ApplicationSetting>>>> {
    auth.require("settings.manage")?;
    let settings = sqlx::query_as::<_, ApplicationSetting>(
        "SELECT * FROM application_settings ORDER BY category ASC, setting_key ASC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(settings)))
}

pub async fn admin_update_setting(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(key): Path<String>,
    Json(payload): Json<UpdateSettingRequest>,
) -> AppResult<Json<ApiResponse<ApplicationSetting>>> {
    auth.require("settings.manage")?;
    let setting = sqlx::query_as::<_, ApplicationSetting>(
        r#"
        INSERT INTO application_settings (setting_key, setting_value, description, updated_by)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (setting_key) DO UPDATE SET
            setting_value = EXCLUDED.setting_value,
            description = COALESCE(EXCLUDED.description, application_settings.description),
            updated_by = EXCLUDED.updated_by
        RETURNING *
        "#,
    )
    .bind(&key)
    .bind(payload.setting_value)
    .bind(payload.description.as_deref())
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "settings.update",
        "application_setting",
        Some(setting.id),
        serde_json::json!({"setting_key": key}),
    )
    .await;

    Ok(Json(ApiResponse::ok(setting)))
}

pub async fn admin_list_audit_logs(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Query(params): Query<PaginationParams>,
) -> AppResult<Json<ApiResponse<PaginatedData<AuditLog>>>> {
    auth.require("audit.view")?;
    let (page, per_page, offset) = params.normalized();

    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM audit_logs")
        .fetch_one(&state.db)
        .await?;
    let items = sqlx::query_as::<_, AuditLog>(
        "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2",
    )
    .bind(per_page)
    .bind(offset)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(ApiResponse::ok(PaginatedData::new(items, page, per_page, total))))
}

pub async fn admin_record_backup_verification(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("settings.manage")?;
    let now = chrono::Utc::now().to_rfc3339();
    sqlx::query(
        r#"
        UPDATE application_settings
        SET setting_value = jsonb_set(setting_value, '{last_verified_at}', to_jsonb($1::text), true),
            updated_by = $2
        WHERE setting_key = 'backup_policy'
        "#,
    )
    .bind(&now)
    .bind(auth.user_id)
    .execute(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "system.backup_verified",
        "application_setting",
        None,
        serde_json::json!({"verified_at": now}),
    )
    .await;

    Ok(Json(ApiResponse::ok(serde_json::json!({
        "verified_at": now,
        "recommended_command": "pg_dump --format=custom --no-owner --file=skillwalk_backup.dump $DATABASE_URL"
    }))))
}
