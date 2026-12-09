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
    dto::{
        AddEnquiryNoteRequest, ConvertEnquiryRequest, CreateEnquiryRequest, UpdateEnquiryRequest,
    },
    errors::{AppError, AppResult},
    middleware::record_audit_log,
    models::{Enquiry, EnquiryNote, Student},
    state::AppState,
    utils::{ApiResponse, PaginatedData, PaginationParams},
};

#[derive(Debug, Deserialize)]
pub struct EnquiryFilterParams {
    pub search: Option<String>,
    pub status: Option<String>,
    pub audience: Option<String>,
    pub course_id: Option<Uuid>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct EnquiryDetailDto {
    pub enquiry: Enquiry,
    pub course_name: Option<String>,
    pub batch_name: Option<String>,
    pub assigned_admin_name: Option<String>,
    pub notes: Vec<EnquiryNoteDto>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct EnquiryNoteDto {
    pub id: Uuid,
    pub enquiry_id: Uuid,
    pub admin_user_id: Option<Uuid>,
    pub admin_name: Option<String>,
    pub note: String,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

#[utoipa::path(
    post,
    path = "/api/v1/enquiries",
    request_body = CreateEnquiryRequest,
    responses((status = 201, description = "Submitted enquiry")),
    tag = "Public Enquiries"
)]
pub async fn create_public_enquiry(
    State(state): State<AppState>,
    Json(payload): Json<CreateEnquiryRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<Enquiry>>)> {
    payload.validate()?;

    let enquiry = sqlx::query_as::<_, Enquiry>(
        r#"
        INSERT INTO enquiries (student_name, email, phone, audience_type, interested_course_id, preferred_batch_id, message, source, lead_status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'new')
        RETURNING *
        "#,
    )
    .bind(payload.student_name.trim())
    .bind(payload.email.trim().to_lowercase())
    .bind(payload.phone.trim())
    .bind(payload.audience_type.as_deref().unwrap_or("students"))
    .bind(payload.interested_course_id)
    .bind(payload.preferred_batch_id)
    .bind(payload.message.as_deref())
    .bind(payload.source.as_deref().unwrap_or("website"))
    .fetch_one(&state.db)
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::with_message(
            enquiry,
            "Thank you! A Skillwalk advisor will reach out shortly.",
        )),
    ))
}

pub async fn admin_list_enquiries(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Query(params): Query<EnquiryFilterParams>,
) -> AppResult<Json<ApiResponse<PaginatedData<EnquiryDetailDto>>>> {
    auth.require("enquiries.view")?;
    let pagination = PaginationParams {
        page: params.page,
        per_page: params.per_page,
    };
    let (page, per_page, offset) = pagination.normalized();

    let search = params
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"));
    let status = params.status.as_deref().filter(|s| !s.trim().is_empty());
    let audience = params.audience.as_deref().filter(|s| !s.trim().is_empty());

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*) FROM enquiries
        WHERE deleted_at IS NULL
          AND ($1::text IS NULL OR student_name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1)
          AND ($2::text IS NULL OR lead_status = $2)
          AND ($3::text IS NULL OR audience_type = $3)
          AND ($4::uuid IS NULL OR interested_course_id = $4)
        "#,
    )
    .bind(search.as_deref())
    .bind(status)
    .bind(audience)
    .bind(params.course_id)
    .fetch_one(&state.db)
    .await?;

    let rows = sqlx::query_as::<_, Enquiry>(
        r#"
        SELECT * FROM enquiries
        WHERE deleted_at IS NULL
          AND ($1::text IS NULL OR student_name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1)
          AND ($2::text IS NULL OR lead_status = $2)
          AND ($3::text IS NULL OR audience_type = $3)
          AND ($4::uuid IS NULL OR interested_course_id = $4)
        ORDER BY created_at DESC
        LIMIT $5 OFFSET $6
        "#,
    )
    .bind(search.as_deref())
    .bind(status)
    .bind(audience)
    .bind(params.course_id)
    .bind(per_page)
    .bind(offset)
    .fetch_all(&state.db)
    .await?;

    let mut items = Vec::with_capacity(rows.len());
    for enq in rows {
        items.push(hydrate_enquiry_detail(&state, enq).await?);
    }

    Ok(Json(ApiResponse::ok(PaginatedData::new(items, page, per_page, total))))
}

async fn hydrate_enquiry_detail(state: &AppState, enquiry: Enquiry) -> AppResult<EnquiryDetailDto> {
    let course_name = if let Some(cid) = enquiry.interested_course_id {
        sqlx::query_scalar::<_, String>("SELECT name FROM courses WHERE id = $1")
            .bind(cid)
            .fetch_optional(&state.db)
            .await?
    } else {
        None
    };

    let batch_name = if let Some(bid) = enquiry.preferred_batch_id {
        sqlx::query_scalar::<_, String>("SELECT name FROM batches WHERE id = $1")
            .bind(bid)
            .fetch_optional(&state.db)
            .await?
    } else {
        None
    };

    let assigned_admin_name = if let Some(aid) = enquiry.assigned_admin_id {
        sqlx::query_scalar::<_, String>("SELECT full_name FROM admin_users WHERE id = $1")
            .bind(aid)
            .fetch_optional(&state.db)
            .await?
    } else {
        None
    };

    let note_rows = sqlx::query_as::<_, (Uuid, Uuid, Option<Uuid>, Option<String>, String, chrono::DateTime<chrono::Utc>)>(
        r#"
        SELECT n.id, n.enquiry_id, n.admin_user_id, u.full_name, n.note, n.created_at
        FROM enquiry_notes n
        LEFT JOIN admin_users u ON u.id = n.admin_user_id
        WHERE n.enquiry_id = $1
        ORDER BY n.created_at DESC
        "#,
    )
    .bind(enquiry.id)
    .fetch_all(&state.db)
    .await?;

    let notes = note_rows
        .into_iter()
        .map(|r| EnquiryNoteDto {
            id: r.0,
            enquiry_id: r.1,
            admin_user_id: r.2,
            admin_name: r.3,
            note: r.4,
            created_at: r.5,
        })
        .collect();

    Ok(EnquiryDetailDto {
        enquiry,
        course_name,
        batch_name,
        assigned_admin_name,
        notes,
    })
}

pub async fn admin_update_enquiry(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateEnquiryRequest>,
) -> AppResult<Json<ApiResponse<EnquiryDetailDto>>> {
    auth.require("enquiries.manage")?;

    let updated = sqlx::query_as::<_, Enquiry>(
        r#"
        UPDATE enquiries SET
            lead_status = COALESCE($2, lead_status),
            assigned_admin_id = COALESCE($3, assigned_admin_id),
            follow_up_date = COALESCE($4, follow_up_date),
            interested_course_id = COALESCE($5, interested_course_id),
            preferred_batch_id = COALESCE($6, preferred_batch_id)
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.lead_status.as_deref())
    .bind(payload.assigned_admin_id)
    .bind(payload.follow_up_date)
    .bind(payload.interested_course_id)
    .bind(payload.preferred_batch_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Enquiry not found".to_string()))?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "enquiry.update",
        "enquiry",
        Some(id),
        serde_json::json!({"lead_status": updated.lead_status}),
    )
    .await;

    let detail = hydrate_enquiry_detail(&state, updated).await?;
    Ok(Json(ApiResponse::ok(detail)))
}

pub async fn admin_add_enquiry_note(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<AddEnquiryNoteRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<EnquiryNote>>)> {
    auth.require("enquiries.manage")?;
    payload.validate()?;

    let note = sqlx::query_as::<_, EnquiryNote>(
        "INSERT INTO enquiry_notes (enquiry_id, admin_user_id, note) VALUES ($1, $2, $3) RETURNING *",
    )
    .bind(id)
    .bind(auth.user_id)
    .bind(payload.note.trim())
    .fetch_one(&state.db)
    .await?;

    Ok((StatusCode::CREATED, Json(ApiResponse::ok(note))))
}

pub async fn admin_convert_enquiry_to_student(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<ConvertEnquiryRequest>,
) -> AppResult<Json<ApiResponse<Student>>> {
    auth.require("enquiries.manage")?;
    auth.require("students.manage")?;

    let mut tx = state.db.begin().await?;
    let enq = sqlx::query_as::<_, Enquiry>(
        "SELECT * FROM enquiries WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
    )
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Enquiry not found".to_string()))?;

    let existing = sqlx::query_as::<_, Student>(
        "SELECT * FROM students WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL",
    )
    .bind(&enq.email)
    .fetch_optional(&mut *tx)
    .await?;

    let audience = if matches!(
        enq.audience_type.as_str(),
        "students" | "graduates" | "professionals"
    ) {
        enq.audience_type.clone()
    } else {
        "students".to_string()
    };

    let student = if let Some(s) = existing {
        s
    } else {
        let code = format!(
            "SW-{}",
            &Uuid::new_v4().simple().to_string()[..8].to_uppercase()
        );
        sqlx::query_as::<_, Student>(
            r#"
            INSERT INTO students (student_code, full_name, email, phone, audience_type, city, organization_or_college, internal_notes)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *
            "#,
        )
        .bind(code)
        .bind(&enq.student_name)
        .bind(enq.email.to_lowercase())
        .bind(&enq.phone)
        .bind(audience)
        .bind(payload.city.as_deref())
        .bind(payload.organization_or_college.as_deref())
        .bind(Some(format!("Converted from enquiry {}", enq.id)))
        .fetch_one(&mut *tx)
        .await?
    };

    sqlx::query(
        "UPDATE enquiries SET lead_status = 'converted', converted_student_id = $2, preferred_batch_id = COALESCE($3, preferred_batch_id) WHERE id = $1",
    )
    .bind(enq.id)
    .bind(student.id)
    .bind(payload.batch_id)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "enquiry.convert",
        "enquiry",
        Some(enq.id),
        serde_json::json!({"student_id": student.id}),
    )
    .await;

    Ok(Json(ApiResponse::with_message(student, "Lead converted to student profile")))
}
