use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::AuthenticatedAdmin,
    dto::UpsertTrainerRequest,
    errors::{AppError, AppResult},
    middleware::{record_audit_log, trigger_frontend_revalidation},
    models::Trainer,
    state::AppState,
    utils::{ApiResponse, PaginatedData, PaginationParams},
};

#[derive(Debug, Deserialize)]
pub struct TrainerFilterParams {
    pub search: Option<String>,
    pub availability: Option<String>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct TrainerAssignedBatch {
    pub batch_id: Uuid,
    pub batch_name: String,
    pub batch_code: String,
    pub course_name: String,
    pub role: String,
    pub status: String,
    pub start_date: chrono::NaiveDate,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct TrainerDetailDto {
    pub trainer: Trainer,
    pub assigned_batches: Vec<TrainerAssignedBatch>,
}

pub async fn list_public_trainers(
    State(state): State<AppState>,
) -> AppResult<Json<ApiResponse<Vec<Trainer>>>> {
    let trainers = sqlx::query_as::<_, Trainer>(
        "SELECT * FROM trainers WHERE deleted_at IS NULL AND is_active = TRUE ORDER BY years_experience DESC, full_name ASC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(trainers)))
}

pub async fn admin_list_trainers(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Query(params): Query<TrainerFilterParams>,
) -> AppResult<Json<ApiResponse<PaginatedData<TrainerDetailDto>>>> {
    auth.require("trainers.view")?;
    let pagination = PaginationParams {
        page: params.page,
        per_page: params.per_page,
    };
    let (page, per_page, offset) = pagination.normalized();

    let search_pattern = params
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"));

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*) FROM trainers
        WHERE deleted_at IS NULL
          AND ($1::text IS NULL OR full_name ILIKE $1 OR email ILIKE $1 OR headline ILIKE $1)
          AND ($2::text IS NULL OR availability_status = $2)
        "#,
    )
    .bind(search_pattern.as_deref())
    .bind(params.availability.as_deref().filter(|s| !s.is_empty()))
    .fetch_one(&state.db)
    .await?;

    let trainers = sqlx::query_as::<_, Trainer>(
        r#"
        SELECT * FROM trainers
        WHERE deleted_at IS NULL
          AND ($1::text IS NULL OR full_name ILIKE $1 OR email ILIKE $1 OR headline ILIKE $1)
          AND ($2::text IS NULL OR availability_status = $2)
        ORDER BY created_at DESC
        LIMIT $3 OFFSET $4
        "#,
    )
    .bind(search_pattern.as_deref())
    .bind(params.availability.as_deref().filter(|s| !s.is_empty()))
    .bind(per_page)
    .bind(offset)
    .fetch_all(&state.db)
    .await?;

    let mut items = Vec::with_capacity(trainers.len());
    for trainer in trainers {
        let rows = sqlx::query_as::<_, (Uuid, String, String, String, String, String, chrono::NaiveDate)>(
            r#"
            SELECT b.id, b.name, b.batch_code, c.name, tb.role, b.status, b.start_date
            FROM trainer_batches tb
            JOIN batches b ON b.id = tb.batch_id
            JOIN courses c ON c.id = b.course_id
            WHERE tb.trainer_id = $1 AND b.deleted_at IS NULL
            ORDER BY b.start_date DESC
            "#,
        )
        .bind(trainer.id)
        .fetch_all(&state.db)
        .await?;

        let assigned_batches = rows
            .into_iter()
            .map(|r| TrainerAssignedBatch {
                batch_id: r.0,
                batch_name: r.1,
                batch_code: r.2,
                course_name: r.3,
                role: r.4,
                status: r.5,
                start_date: r.6,
            })
            .collect();

        items.push(TrainerDetailDto {
            trainer,
            assigned_batches,
        });
    }

    Ok(Json(ApiResponse::ok(PaginatedData::new(items, page, per_page, total))))
}

pub async fn admin_create_trainer(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertTrainerRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<Trainer>>)> {
    auth.require("trainers.manage")?;
    payload.validate()?;

    let trainer = sqlx::query_as::<_, Trainer>(
        r#"
        INSERT INTO trainers (
            full_name, email, phone, headline, bio, photo_url, expertise,
            years_experience, availability_status, availability_notes, linkedin_url, is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *
        "#,
    )
    .bind(payload.full_name.trim())
    .bind(payload.email.trim().to_lowercase())
    .bind(payload.phone.as_deref())
    .bind(payload.headline.trim())
    .bind(payload.bio.trim())
    .bind(payload.photo_url.as_deref())
    .bind(serde_json::json!(payload.expertise.unwrap_or_default()))
    .bind(payload.years_experience)
    .bind(payload.availability_status.as_deref().unwrap_or("available"))
    .bind(payload.availability_notes.as_deref())
    .bind(payload.linkedin_url.as_deref())
    .bind(payload.is_active.unwrap_or(true))
    .fetch_one(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "trainer.create",
        "trainer",
        Some(trainer.id),
        serde_json::json!({"full_name": trainer.full_name}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["trainers", "courses"]).await;

    Ok((StatusCode::CREATED, Json(ApiResponse::ok(trainer))))
}

pub async fn admin_update_trainer(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpsertTrainerRequest>,
) -> AppResult<Json<ApiResponse<Trainer>>> {
    auth.require("trainers.manage")?;
    payload.validate()?;

    let trainer = sqlx::query_as::<_, Trainer>(
        r#"
        UPDATE trainers SET
            full_name = $2, email = $3, phone = $4, headline = $5, bio = $6,
            photo_url = $7, expertise = COALESCE($8, expertise),
            years_experience = $9,
            availability_status = COALESCE($10, availability_status),
            availability_notes = $11, linkedin_url = $12,
            is_active = COALESCE($13, is_active)
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.full_name.trim())
    .bind(payload.email.trim().to_lowercase())
    .bind(payload.phone.as_deref())
    .bind(payload.headline.trim())
    .bind(payload.bio.trim())
    .bind(payload.photo_url.as_deref())
    .bind(payload.expertise.map(|v| serde_json::json!(v)))
    .bind(payload.years_experience)
    .bind(payload.availability_status.as_deref())
    .bind(payload.availability_notes.as_deref())
    .bind(payload.linkedin_url.as_deref())
    .bind(payload.is_active)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Trainer not found".to_string()))?;

    trigger_frontend_revalidation(&state, &["trainers", "courses"]).await;
    Ok(Json(ApiResponse::ok(trainer)))
}

pub async fn admin_delete_trainer(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("trainers.manage")?;
    sqlx::query("UPDATE trainers SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(&state.db)
        .await?;
    trigger_frontend_revalidation(&state, &["trainers", "courses"]).await;
    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}
