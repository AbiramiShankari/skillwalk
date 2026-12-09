use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::Utc;
use sqlx::{Postgres, QueryBuilder};
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::AuthenticatedAdmin,
    dto::{
        AssignBatchTrainersRequest, BatchDetailDto, BatchFilterParams, PublicBatchSummary,
        UpdateBatchStatusRequest, UpsertBatchRequest, UpsertBatchScheduleRequest,
    },
    errors::{AppError, AppResult},
    middleware::{record_audit_log, trigger_frontend_revalidation},
    models::{Batch, BatchSchedule, Course, Trainer},
    services::{enrolment::recalculate_batch_seats_tx, pricing::compute_price_breakdown},
    state::AppState,
    utils::{ApiResponse, PaginatedData},
};

pub async fn hydrate_batch_summaries(
    state: &AppState,
    course: &Course,
    batches: Vec<Batch>,
) -> AppResult<Vec<PublicBatchSummary>> {
    let now = Utc::now();
    let mut results = Vec::with_capacity(batches.len());

    for batch in batches {
        let pricing = compute_price_breakdown(course, Some(&batch), None, now)?;
        let trainers = sqlx::query_as::<_, Trainer>(
            r#"
            SELECT t.*
            FROM trainers t
            JOIN trainer_batches tb ON tb.trainer_id = t.id
            WHERE tb.batch_id = $1 AND t.deleted_at IS NULL AND t.is_active = TRUE
            ORDER BY CASE tb.role WHEN 'lead' THEN 0 WHEN 'co_trainer' THEN 1 ELSE 2 END, t.full_name ASC
            "#,
        )
        .bind(batch.id)
        .fetch_all(&state.db)
        .await?;

        let schedules = sqlx::query_as::<_, BatchSchedule>(
            "SELECT * FROM batch_schedules WHERE batch_id = $1 ORDER BY created_at ASC",
        )
        .bind(batch.id)
        .fetch_all(&state.db)
        .await?;

        results.push(PublicBatchSummary {
            batch,
            pricing,
            trainers,
            schedules,
        });
    }

    Ok(results)
}

#[utoipa::path(
    get,
    path = "/api/v1/courses/{id}/batches",
    params(("id" = Uuid, Path, description = "Course ID")),
    responses((status = 200, description = "Published course upcoming/open batches")),
    tag = "Public Batches"
)]
pub async fn list_public_course_batches(
    State(state): State<AppState>,
    Path(course_id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Vec<PublicBatchSummary>>>> {
    let course = sqlx::query_as::<_, Course>(
        "SELECT * FROM courses WHERE id = $1 AND status = 'published' AND deleted_at IS NULL",
    )
    .bind(course_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Course not found".to_string()))?;

    let batches = sqlx::query_as::<_, Batch>(
        r#"
        SELECT * FROM batches
        WHERE course_id = $1
          AND deleted_at IS NULL
          AND status IN ('upcoming', 'registration_open', 'filling_fast', 'full', 'ongoing')
        ORDER BY start_date ASC
        "#,
    )
    .bind(course.id)
    .fetch_all(&state.db)
    .await?;

    let summaries = hydrate_batch_summaries(&state, &course, batches).await?;
    Ok(Json(ApiResponse::ok(summaries)))
}

pub async fn admin_list_batches(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Query(params): Query<BatchFilterParams>,
) -> AppResult<Json<ApiResponse<PaginatedData<BatchDetailDto>>>> {
    auth.require("batches.view")?;

    let page = params.page.unwrap_or(1).max(1);
    let per_page = params.per_page.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * per_page;

    let mut count_qb: QueryBuilder<Postgres> =
        QueryBuilder::new("SELECT COUNT(*) FROM batches b JOIN courses c ON c.id = b.course_id WHERE b.deleted_at IS NULL AND c.deleted_at IS NULL");
    let mut list_qb: QueryBuilder<Postgres> = QueryBuilder::new(
        "SELECT b.* FROM batches b JOIN courses c ON c.id = b.course_id WHERE b.deleted_at IS NULL AND c.deleted_at IS NULL",
    );

    if let Some(course_id) = params.course_id {
        count_qb.push(" AND b.course_id = ").push_bind(course_id);
        list_qb.push(" AND b.course_id = ").push_bind(course_id);
    }
    if let Some(ref status) = params.status {
        if !status.trim().is_empty() {
            count_qb.push(" AND b.status = ").push_bind(status.trim().to_string());
            list_qb.push(" AND b.status = ").push_bind(status.trim().to_string());
        }
    }
    if let Some(ref search) = params.search {
        let s = search.trim();
        if !s.is_empty() {
            let pattern = format!("%{s}%");
            count_qb
                .push(" AND (b.name ILIKE ")
                .push_bind(pattern.clone())
                .push(" OR b.batch_code ILIKE ")
                .push_bind(pattern.clone())
                .push(" OR c.name ILIKE ")
                .push_bind(pattern.clone())
                .push(")");
            list_qb
                .push(" AND (b.name ILIKE ")
                .push_bind(pattern.clone())
                .push(" OR b.batch_code ILIKE ")
                .push_bind(pattern.clone())
                .push(" OR c.name ILIKE ")
                .push_bind(pattern)
                .push(")");
        }
    }

    let total: i64 = count_qb.build_query_scalar().fetch_one(&state.db).await?;
    list_qb
        .push(" ORDER BY b.start_date DESC, b.created_at DESC LIMIT ")
        .push_bind(per_page)
        .push(" OFFSET ")
        .push_bind(offset);

    let batches = list_qb
        .build_query_as::<Batch>()
        .fetch_all(&state.db)
        .await?;

    let mut items = Vec::with_capacity(batches.len());
    for batch in batches {
        items.push(build_batch_detail(&state, batch).await?);
    }

    Ok(Json(ApiResponse::ok(PaginatedData::new(items, page, per_page, total))))
}

async fn build_batch_detail(state: &AppState, batch: Batch) -> AppResult<BatchDetailDto> {
    let course = sqlx::query_as::<_, Course>("SELECT * FROM courses WHERE id = $1")
        .bind(batch.course_id)
        .fetch_one(&state.db)
        .await?;

    let confirmed_enrolments: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM enrolments WHERE batch_id = $1 AND status = 'confirmed' AND deleted_at IS NULL",
    )
    .bind(batch.id)
    .fetch_one(&state.db)
    .await?;

    let pricing = compute_price_breakdown(&course, Some(&batch), None, Utc::now())?;
    let trainers = sqlx::query_as::<_, Trainer>(
        "SELECT t.* FROM trainers t JOIN trainer_batches tb ON tb.trainer_id = t.id WHERE tb.batch_id = $1 AND t.deleted_at IS NULL",
    )
    .bind(batch.id)
    .fetch_all(&state.db)
    .await?;
    let schedules = sqlx::query_as::<_, BatchSchedule>(
        "SELECT * FROM batch_schedules WHERE batch_id = $1 ORDER BY created_at ASC",
    )
    .bind(batch.id)
    .fetch_all(&state.db)
    .await?;

    Ok(BatchDetailDto {
        batch,
        course_name: course.name,
        course_slug: course.slug,
        confirmed_enrolments,
        pricing,
        trainers,
        schedules,
    })
}

pub async fn admin_get_batch(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<BatchDetailDto>>> {
    auth.require("batches.view")?;
    let batch = sqlx::query_as::<_, Batch>("SELECT * FROM batches WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Batch not found".to_string()))?;

    let detail = build_batch_detail(&state, batch).await?;
    Ok(Json(ApiResponse::ok(detail)))
}

#[utoipa::path(
    post,
    path = "/api/v1/admin/batches",
    request_body = UpsertBatchRequest,
    responses((status = 201, description = "Created batch")),
    tag = "Admin Batches"
)]
pub async fn admin_create_batch(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertBatchRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<BatchDetailDto>>)> {
    auth.require("batches.manage")?;
    payload.validate()?;

    if payload.end_date < payload.start_date {
        return Err(AppError::BadRequest("End date must be on or after start date".to_string()));
    }

    let mut tx = state.db.begin().await?;
    let batch = sqlx::query_as::<_, Batch>(
        r#"
        INSERT INTO batches (
            course_id, name, batch_code, start_date, end_date,
            registration_open_date, registration_close_date, class_start_time, class_end_time,
            timezone, days_of_week, duration_label, learning_mode, venue_details, meeting_url,
            max_capacity, available_seats, status, registration_status,
            batch_fee, discount_amount, discount_percentage, early_bird_price, early_bird_valid_until,
            registration_fee, installment_options, currency, tax_rate, offer_title, offer_valid_until,
            created_by
        )
        VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
            $16, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
        )
        RETURNING *
        "#,
    )
    .bind(payload.course_id)
    .bind(payload.name.trim())
    .bind(payload.batch_code.trim().to_uppercase())
    .bind(payload.start_date)
    .bind(payload.end_date)
    .bind(payload.registration_open_date)
    .bind(payload.registration_close_date)
    .bind(payload.class_start_time)
    .bind(payload.class_end_time)
    .bind(payload.timezone.as_deref().unwrap_or("Asia/Kolkata"))
    .bind(serde_json::json!(payload.days_of_week))
    .bind(payload.duration_label.trim())
    .bind(&payload.learning_mode)
    .bind(payload.venue_details.as_deref())
    .bind(payload.meeting_url.as_deref())
    .bind(payload.max_capacity)
    .bind(payload.status.as_deref().unwrap_or("draft"))
    .bind(payload.registration_status.as_deref().unwrap_or("not_opened"))
    .bind(payload.batch_fee)
    .bind(payload.discount_amount.unwrap_or_default())
    .bind(payload.discount_percentage.unwrap_or_default())
    .bind(payload.early_bird_price)
    .bind(payload.early_bird_valid_until)
    .bind(payload.registration_fee)
    .bind(payload.installment_options.clone())
    .bind(payload.currency.as_deref())
    .bind(payload.tax_rate)
    .bind(payload.offer_title.as_deref())
    .bind(payload.offer_valid_until)
    .bind(auth.user_id)
    .fetch_one(&mut *tx)
    .await?;

    if let Some(ref trainer_ids) = payload.trainer_ids {
        for (idx, trainer_id) in trainer_ids.iter().enumerate() {
            let role = if idx == 0 { "lead" } else { "co_trainer" };
            sqlx::query(
                "INSERT INTO trainer_batches (trainer_id, batch_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
            )
            .bind(trainer_id)
            .bind(batch.id)
            .bind(role)
            .execute(&mut *tx)
            .await?;
        }
    }

    tx.commit().await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "batch.create",
        "batch",
        Some(batch.id),
        serde_json::json!({"batch_code": batch.batch_code, "course_id": batch.course_id}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;

    let detail = build_batch_detail(&state, batch).await?;
    Ok((StatusCode::CREATED, Json(ApiResponse::with_message(detail, "Batch created"))))
}

#[utoipa::path(
    put,
    path = "/api/v1/admin/batches/{id}",
    request_body = UpsertBatchRequest,
    responses((status = 200, description = "Updated batch")),
    tag = "Admin Batches"
)]
pub async fn admin_update_batch(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpsertBatchRequest>,
) -> AppResult<Json<ApiResponse<BatchDetailDto>>> {
    auth.require("batches.manage")?;
    payload.validate()?;

    if payload.end_date < payload.start_date {
        return Err(AppError::BadRequest("End date must be on or after start date".to_string()));
    }

    let mut tx = state.db.begin().await?;
    let confirmed_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM enrolments WHERE batch_id = $1 AND status = 'confirmed' AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_one(&mut *tx)
    .await?;

    if (payload.max_capacity as i64) < confirmed_count {
        return Err(AppError::BadRequest(format!(
            "Max capacity ({}) cannot be lower than existing confirmed enrolments ({confirmed_count})",
            payload.max_capacity
        )));
    }

    let batch = sqlx::query_as::<_, Batch>(
        r#"
        UPDATE batches SET
            course_id = $2, name = $3, batch_code = $4, start_date = $5, end_date = $6,
            registration_open_date = $7, registration_close_date = $8,
            class_start_time = $9, class_end_time = $10, timezone = $11,
            days_of_week = $12, duration_label = $13, learning_mode = $14,
            venue_details = $15, meeting_url = $16, max_capacity = $17,
            status = COALESCE($18, status),
            registration_status = COALESCE($19, registration_status),
            batch_fee = $20,
            discount_amount = COALESCE($21, discount_amount),
            discount_percentage = COALESCE($22, discount_percentage),
            early_bird_price = $23, early_bird_valid_until = $24,
            registration_fee = $25, installment_options = $26,
            currency = $27, tax_rate = $28, offer_title = $29, offer_valid_until = $30
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.course_id)
    .bind(payload.name.trim())
    .bind(payload.batch_code.trim().to_uppercase())
    .bind(payload.start_date)
    .bind(payload.end_date)
    .bind(payload.registration_open_date)
    .bind(payload.registration_close_date)
    .bind(payload.class_start_time)
    .bind(payload.class_end_time)
    .bind(payload.timezone.as_deref().unwrap_or("Asia/Kolkata"))
    .bind(serde_json::json!(payload.days_of_week))
    .bind(payload.duration_label.trim())
    .bind(&payload.learning_mode)
    .bind(payload.venue_details.as_deref())
    .bind(payload.meeting_url.as_deref())
    .bind(payload.max_capacity)
    .bind(payload.status.as_deref())
    .bind(payload.registration_status.as_deref())
    .bind(payload.batch_fee)
    .bind(payload.discount_amount)
    .bind(payload.discount_percentage)
    .bind(payload.early_bird_price)
    .bind(payload.early_bird_valid_until)
    .bind(payload.registration_fee)
    .bind(payload.installment_options.clone())
    .bind(payload.currency.as_deref())
    .bind(payload.tax_rate)
    .bind(payload.offer_title.as_deref())
    .bind(payload.offer_valid_until)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Batch not found".to_string()))?;

    if let Some(ref trainer_ids) = payload.trainer_ids {
        sqlx::query("DELETE FROM trainer_batches WHERE batch_id = $1")
            .bind(batch.id)
            .execute(&mut *tx)
            .await?;
        for (idx, trainer_id) in trainer_ids.iter().enumerate() {
            let role = if idx == 0 { "lead" } else { "co_trainer" };
            sqlx::query("INSERT INTO trainer_batches (trainer_id, batch_id, role) VALUES ($1, $2, $3)")
                .bind(trainer_id)
                .bind(batch.id)
                .bind(role)
                .execute(&mut *tx)
                .await?;
        }
    }

    recalculate_batch_seats_tx(&mut tx, batch.id).await?;
    tx.commit().await?;

    let refreshed = sqlx::query_as::<_, Batch>("SELECT * FROM batches WHERE id = $1")
        .bind(id)
        .fetch_one(&state.db)
        .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "batch.update",
        "batch",
        Some(id),
        serde_json::json!({"batch_code": refreshed.batch_code}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;

    let detail = build_batch_detail(&state, refreshed).await?;
    Ok(Json(ApiResponse::with_message(detail, "Batch updated")))
}

pub async fn admin_update_batch_status(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateBatchStatusRequest>,
) -> AppResult<Json<ApiResponse<Batch>>> {
    auth.require("batches.manage")?;

    let updated = sqlx::query_as::<_, Batch>(
        r#"
        UPDATE batches
        SET status = $2,
            registration_status = COALESCE($3, registration_status)
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(&payload.status)
    .bind(payload.registration_status.as_deref())
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Batch not found".to_string()))?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "batch.status",
        "batch",
        Some(id),
        serde_json::json!({"status": updated.status}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;

    Ok(Json(ApiResponse::ok(updated)))
}

pub async fn admin_add_batch_schedule(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(batch_id): Path<Uuid>,
    Json(payload): Json<UpsertBatchScheduleRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<BatchSchedule>>)> {
    auth.require("batches.manage")?;
    let schedule = sqlx::query_as::<_, BatchSchedule>(
        r#"
        INSERT INTO batch_schedules (batch_id, day_of_week, start_time, end_time, session_title, venue_or_link)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
        "#,
    )
    .bind(batch_id)
    .bind(&payload.day_of_week)
    .bind(payload.start_time)
    .bind(payload.end_time)
    .bind(payload.session_title.as_deref())
    .bind(payload.venue_or_link.as_deref())
    .fetch_one(&state.db)
    .await?;

    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;
    Ok((StatusCode::CREATED, Json(ApiResponse::ok(schedule))))
}

pub async fn admin_delete_batch_schedule(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path((batch_id, schedule_id)): Path<(Uuid, Uuid)>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("batches.manage")?;
    sqlx::query("DELETE FROM batch_schedules WHERE id = $1 AND batch_id = $2")
        .bind(schedule_id)
        .bind(batch_id)
        .execute(&state.db)
        .await?;
    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;
    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}

pub async fn admin_assign_batch_trainers(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(batch_id): Path<Uuid>,
    Json(payload): Json<AssignBatchTrainersRequest>,
) -> AppResult<Json<ApiResponse<Vec<Trainer>>>> {
    auth.require("batches.manage")?;
    let mut tx = state.db.begin().await?;
    sqlx::query("DELETE FROM trainer_batches WHERE batch_id = $1")
        .bind(batch_id)
        .execute(&mut *tx)
        .await?;

    for item in &payload.assignments {
        sqlx::query("INSERT INTO trainer_batches (trainer_id, batch_id, role) VALUES ($1, $2, $3)")
            .bind(item.trainer_id)
            .bind(batch_id)
            .bind(item.role.as_deref().unwrap_or("lead"))
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;

    let trainers = sqlx::query_as::<_, Trainer>(
        "SELECT t.* FROM trainers t JOIN trainer_batches tb ON tb.trainer_id = t.id WHERE tb.batch_id = $1 AND t.deleted_at IS NULL",
    )
    .bind(batch_id)
    .fetch_all(&state.db)
    .await?;

    trigger_frontend_revalidation(&state, &["courses", "batches", "trainers"]).await;
    Ok(Json(ApiResponse::ok(trainers)))
}

pub async fn admin_delete_batch(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("batches.manage")?;

    let active_enrolments: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM enrolments WHERE batch_id = $1 AND status = 'confirmed' AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_one(&state.db)
    .await?;

    if active_enrolments > 0 {
        return Err(AppError::Conflict(
            "Cannot delete a batch with confirmed enrolments; cancel the batch instead".to_string(),
        ));
    }

    sqlx::query("UPDATE batches SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(&state.db)
        .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "batch.delete",
        "batch",
        Some(id),
        serde_json::json!({}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;

    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}
