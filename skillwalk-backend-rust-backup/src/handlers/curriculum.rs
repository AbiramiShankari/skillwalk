use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::AuthenticatedAdmin,
    dto::{PublicCurriculumModule, ReorderRequest, UpsertLessonRequest, UpsertModuleRequest},
    errors::{AppError, AppResult},
    middleware::{record_audit_log, trigger_frontend_revalidation},
    models::{CurriculumLesson, CurriculumModule},
    state::AppState,
    utils::ApiResponse,
};

pub async fn get_public_course_curriculum(
    State(state): State<AppState>,
    Path(course_id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Vec<PublicCurriculumModule>>>> {
    let modules = sqlx::query_as::<_, CurriculumModule>(
        r#"
        SELECT m.* FROM curriculum_modules m
        JOIN courses c ON c.id = m.course_id
        WHERE m.course_id = $1 AND c.status = 'published' AND c.deleted_at IS NULL
          AND m.is_published = TRUE AND m.deleted_at IS NULL
        ORDER BY m.sort_order ASC, m.created_at ASC
        "#,
    )
    .bind(course_id)
    .fetch_all(&state.db)
    .await?;

    let mut result = Vec::with_capacity(modules.len());
    for module in modules {
        let lessons = sqlx::query_as::<_, CurriculumLesson>(
            "SELECT * FROM curriculum_lessons WHERE module_id = $1 AND is_published = TRUE AND deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC",
        )
        .bind(module.id)
        .fetch_all(&state.db)
        .await?;
        result.push(PublicCurriculumModule { module, lessons });
    }

    Ok(Json(ApiResponse::ok(result)))
}

pub async fn admin_get_course_curriculum(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(course_id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Vec<PublicCurriculumModule>>>> {
    auth.require("curriculum.view")?;
    let modules = sqlx::query_as::<_, CurriculumModule>(
        "SELECT * FROM curriculum_modules WHERE course_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC",
    )
    .bind(course_id)
    .fetch_all(&state.db)
    .await?;

    let mut result = Vec::with_capacity(modules.len());
    for module in modules {
        let lessons = sqlx::query_as::<_, CurriculumLesson>(
            "SELECT * FROM curriculum_lessons WHERE module_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC",
        )
        .bind(module.id)
        .fetch_all(&state.db)
        .await?;
        result.push(PublicCurriculumModule { module, lessons });
    }

    Ok(Json(ApiResponse::ok(result)))
}

pub async fn admin_create_module(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertModuleRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<CurriculumModule>>)> {
    auth.require("curriculum.manage")?;
    payload.validate()?;

    let next_order: i32 = if let Some(o) = payload.sort_order {
        o
    } else {
        sqlx::query_scalar::<_, i32>(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM curriculum_modules WHERE course_id = $1 AND deleted_at IS NULL",
        )
        .bind(payload.course_id)
        .fetch_one(&state.db)
        .await?
    };

    let module = sqlx::query_as::<_, CurriculumModule>(
        r#"
        INSERT INTO curriculum_modules (course_id, title, description, sort_order, duration_minutes, learning_outcomes, is_published)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
        "#,
    )
    .bind(payload.course_id)
    .bind(payload.title.trim())
    .bind(payload.description.as_deref())
    .bind(next_order)
    .bind(payload.duration_minutes.unwrap_or(0))
    .bind(serde_json::json!(payload.learning_outcomes.unwrap_or_default()))
    .bind(payload.is_published.unwrap_or(true))
    .fetch_one(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "curriculum.module.create",
        "curriculum_module",
        Some(module.id),
        serde_json::json!({"course_id": module.course_id, "title": module.title}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses"]).await;

    Ok((StatusCode::CREATED, Json(ApiResponse::ok(module))))
}

pub async fn admin_update_module(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpsertModuleRequest>,
) -> AppResult<Json<ApiResponse<CurriculumModule>>> {
    auth.require("curriculum.manage")?;
    payload.validate()?;

    let module = sqlx::query_as::<_, CurriculumModule>(
        r#"
        UPDATE curriculum_modules
        SET title = $2, description = $3,
            sort_order = COALESCE($4, sort_order),
            duration_minutes = COALESCE($5, duration_minutes),
            learning_outcomes = COALESCE($6, learning_outcomes),
            is_published = COALESCE($7, is_published)
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.title.trim())
    .bind(payload.description.as_deref())
    .bind(payload.sort_order)
    .bind(payload.duration_minutes)
    .bind(payload.learning_outcomes.map(|v| serde_json::json!(v)))
    .bind(payload.is_published)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Module not found".to_string()))?;

    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok(Json(ApiResponse::ok(module)))
}

pub async fn admin_delete_module(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("curriculum.manage")?;
    sqlx::query("UPDATE curriculum_modules SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(&state.db)
        .await?;
    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}

pub async fn admin_reorder_modules(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<ReorderRequest>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("curriculum.manage")?;
    let mut tx = state.db.begin().await?;
    for item in &payload.items {
        sqlx::query("UPDATE curriculum_modules SET sort_order = $2 WHERE id = $1")
            .bind(item.id)
            .bind(item.sort_order)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok(Json(ApiResponse::ok(serde_json::json!({"reordered": true}))))
}

pub async fn admin_create_lesson(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertLessonRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<CurriculumLesson>>)> {
    auth.require("curriculum.manage")?;
    payload.validate()?;

    let next_order: i32 = if let Some(o) = payload.sort_order {
        o
    } else {
        sqlx::query_scalar::<_, i32>(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM curriculum_lessons WHERE module_id = $1 AND deleted_at IS NULL",
        )
        .bind(payload.module_id)
        .fetch_one(&state.db)
        .await?
    };

    let lesson = sqlx::query_as::<_, CurriculumLesson>(
        r#"
        INSERT INTO curriculum_lessons (
            module_id, chapter_title, title, description, topics, learning_outcomes,
            duration_minutes, sort_order, supporting_document_url, supporting_document_name, is_published
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *
        "#,
    )
    .bind(payload.module_id)
    .bind(payload.chapter_title.as_deref())
    .bind(payload.title.trim())
    .bind(payload.description.as_deref())
    .bind(serde_json::json!(payload.topics.unwrap_or_default()))
    .bind(serde_json::json!(payload.learning_outcomes.unwrap_or_default()))
    .bind(payload.duration_minutes.unwrap_or(0))
    .bind(next_order)
    .bind(payload.supporting_document_url.as_deref())
    .bind(payload.supporting_document_name.as_deref())
    .bind(payload.is_published.unwrap_or(true))
    .fetch_one(&state.db)
    .await?;

    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok((StatusCode::CREATED, Json(ApiResponse::ok(lesson))))
}

pub async fn admin_update_lesson(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpsertLessonRequest>,
) -> AppResult<Json<ApiResponse<CurriculumLesson>>> {
    auth.require("curriculum.manage")?;
    payload.validate()?;

    let lesson = sqlx::query_as::<_, CurriculumLesson>(
        r#"
        UPDATE curriculum_lessons
        SET chapter_title = $2, title = $3, description = $4,
            topics = COALESCE($5, topics),
            learning_outcomes = COALESCE($6, learning_outcomes),
            duration_minutes = COALESCE($7, duration_minutes),
            sort_order = COALESCE($8, sort_order),
            supporting_document_url = $9,
            supporting_document_name = $10,
            is_published = COALESCE($11, is_published)
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.chapter_title.as_deref())
    .bind(payload.title.trim())
    .bind(payload.description.as_deref())
    .bind(payload.topics.map(|v| serde_json::json!(v)))
    .bind(payload.learning_outcomes.map(|v| serde_json::json!(v)))
    .bind(payload.duration_minutes)
    .bind(payload.sort_order)
    .bind(payload.supporting_document_url.as_deref())
    .bind(payload.supporting_document_name.as_deref())
    .bind(payload.is_published)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Lesson not found".to_string()))?;

    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok(Json(ApiResponse::ok(lesson)))
}

pub async fn admin_delete_lesson(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("curriculum.manage")?;
    sqlx::query("UPDATE curriculum_lessons SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(&state.db)
        .await?;
    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}

pub async fn admin_reorder_lessons(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<ReorderRequest>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("curriculum.manage")?;
    let mut tx = state.db.begin().await?;
    for item in &payload.items {
        sqlx::query("UPDATE curriculum_lessons SET sort_order = $2 WHERE id = $1")
            .bind(item.id)
            .bind(item.sort_order)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok(Json(ApiResponse::ok(serde_json::json!({"reordered": true}))))
}
