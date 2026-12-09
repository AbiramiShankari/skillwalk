use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::Utc;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::AuthenticatedAdmin,
    dto::{
        AdminEnrolmentRequest, PricePreviewRequest, PublicEnrolmentRequest, RecordPaymentRequest,
        UpsertCouponRequest, UpsertStudentRequest,
    },
    errors::{AppError, AppResult},
    middleware::{record_audit_log, trigger_frontend_revalidation},
    models::{Batch, Coupon, Course, Enrolment, Payment, Student},
    services::{
        enrolment::{create_enrolment_transactional, recalculate_batch_seats_tx, CreateEnrolmentCommand},
        pricing::{compute_price_breakdown, PriceBreakdown},
    },
    state::AppState,
    utils::{ApiResponse, PaginatedData, PaginationParams},
};

#[derive(Debug, Serialize, ToSchema)]
pub struct EnrolmentSummaryDto {
    pub enrolment: Enrolment,
    pub student: Student,
    pub course_name: String,
    pub batch_name: String,
    pub batch_code: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct StudentDetailDto {
    pub student: Student,
    pub enrolments: Vec<EnrolmentSummaryDto>,
    pub payments: Vec<Payment>,
}

#[derive(Debug, Deserialize)]
pub struct StudentFilterParams {
    pub search: Option<String>,
    pub status: Option<String>,
    pub audience: Option<String>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

#[utoipa::path(
    post,
    path = "/api/v1/pricing/preview",
    request_body = PricePreviewRequest,
    responses((status = 200, description = "Server-calculated pricing breakdown")),
    tag = "Public Pricing"
)]
pub async fn preview_pricing(
    State(state): State<AppState>,
    Json(payload): Json<PricePreviewRequest>,
) -> AppResult<Json<ApiResponse<PriceBreakdown>>> {
    let course = sqlx::query_as::<_, Course>(
        "SELECT * FROM courses WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(payload.course_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Course not found".to_string()))?;

    let batch = if let Some(batch_id) = payload.batch_id {
        Some(
            sqlx::query_as::<_, Batch>(
                "SELECT * FROM batches WHERE id = $1 AND course_id = $2 AND deleted_at IS NULL",
            )
            .bind(batch_id)
            .bind(course.id)
            .fetch_optional(&state.db)
            .await?
            .ok_or_else(|| AppError::NotFound("Batch not found".to_string()))?,
        )
    } else {
        None
    };

    let coupon = if let Some(ref code) = payload.coupon_code {
        let trimmed = code.trim().to_uppercase();
        if trimmed.is_empty() {
            None
        } else {
            Some(
                sqlx::query_as::<_, Coupon>(
                    "SELECT * FROM coupons WHERE UPPER(code) = $1 AND deleted_at IS NULL",
                )
                .bind(&trimmed)
                .fetch_optional(&state.db)
                .await?
                .ok_or_else(|| AppError::BadRequest("Invalid coupon code".to_string()))?,
            )
        }
    } else {
        None
    };

    let breakdown = compute_price_breakdown(&course, batch.as_ref(), coupon.as_ref(), Utc::now())?;
    Ok(Json(ApiResponse::ok(breakdown)))
}

#[utoipa::path(
    post,
    path = "/api/v1/enrolments",
    request_body = PublicEnrolmentRequest,
    responses((status = 201, description = "Enrolment created with backend-calculated fees")),
    tag = "Public Enrolments"
)]
pub async fn create_public_enrolment(
    State(state): State<AppState>,
    Json(payload): Json<PublicEnrolmentRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<serde_json::Value>>)> {
    payload.validate()?;

    let result = create_enrolment_transactional(
        &state.db,
        CreateEnrolmentCommand {
            full_name: payload.full_name,
            email: payload.email,
            phone: payload.phone,
            audience_type: payload.audience_type,
            city: payload.city,
            organization_or_college: payload.organization_or_college,
            batch_id: payload.batch_id,
            coupon_code: payload.coupon_code,
            payment_plan: payload.payment_plan.unwrap_or_else(|| "full".to_string()),
            initial_payment_amount: None,
            payment_method: None,
            transaction_reference: None,
            notes: payload.notes,
            recorded_by: None,
            confirm_immediately: true,
        },
    )
    .await?;

    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::with_message(
            serde_json::json!({
                "enrolment": result.enrolment,
                "student": result.student,
                "pricing": result.pricing,
            }),
            "Registration confirmed successfully",
        )),
    ))
}

pub async fn admin_create_enrolment(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<AdminEnrolmentRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<serde_json::Value>>)> {
    auth.require("students.manage")?;
    payload.validate()?;

    let result = create_enrolment_transactional(
        &state.db,
        CreateEnrolmentCommand {
            full_name: payload.full_name,
            email: payload.email,
            phone: payload.phone,
            audience_type: payload.audience_type,
            city: payload.city,
            organization_or_college: payload.organization_or_college,
            batch_id: payload.batch_id,
            coupon_code: payload.coupon_code,
            payment_plan: payload.payment_plan.unwrap_or_else(|| "full".to_string()),
            initial_payment_amount: payload.initial_payment_amount,
            payment_method: payload.payment_method,
            transaction_reference: payload.transaction_reference,
            notes: payload.notes,
            recorded_by: Some(auth.user_id),
            confirm_immediately: true,
        },
    )
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "enrolment.create",
        "enrolment",
        Some(result.enrolment.id),
        serde_json::json!({
            "enrolment_number": result.enrolment.enrolment_number,
            "batch_id": result.enrolment.batch_id,
            "total_payable": result.enrolment.total_payable
        }),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::with_message(
            serde_json::json!({
                "enrolment": result.enrolment,
                "student": result.student,
                "pricing": result.pricing,
            }),
            "Student enrolled successfully",
        )),
    ))
}

pub async fn admin_list_students(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Query(params): Query<StudentFilterParams>,
) -> AppResult<Json<ApiResponse<PaginatedData<Student>>>> {
    auth.require("students.view")?;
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
        SELECT COUNT(*) FROM students
        WHERE deleted_at IS NULL
          AND ($1::text IS NULL OR full_name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1 OR student_code ILIKE $1)
          AND ($2::text IS NULL OR status = $2)
          AND ($3::text IS NULL OR audience_type = $3)
        "#,
    )
    .bind(search.as_deref())
    .bind(status)
    .bind(audience)
    .fetch_one(&state.db)
    .await?;

    let items = sqlx::query_as::<_, Student>(
        r#"
        SELECT * FROM students
        WHERE deleted_at IS NULL
          AND ($1::text IS NULL OR full_name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1 OR student_code ILIKE $1)
          AND ($2::text IS NULL OR status = $2)
          AND ($3::text IS NULL OR audience_type = $3)
        ORDER BY created_at DESC
        LIMIT $4 OFFSET $5
        "#,
    )
    .bind(search.as_deref())
    .bind(status)
    .bind(audience)
    .bind(per_page)
    .bind(offset)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(ApiResponse::ok(PaginatedData::new(items, page, per_page, total))))
}

pub async fn admin_get_student(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<StudentDetailDto>>> {
    auth.require("students.view")?;
    let student = sqlx::query_as::<_, Student>(
        "SELECT * FROM students WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Student not found".to_string()))?;

    let enrolment_rows = sqlx::query_as::<_, Enrolment>(
        "SELECT * FROM enrolments WHERE student_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC",
    )
    .bind(student.id)
    .fetch_all(&state.db)
    .await?;

    let mut enrolments = Vec::with_capacity(enrolment_rows.len());
    for enr in enrolment_rows {
        let course_name: String = sqlx::query_scalar("SELECT name FROM courses WHERE id = $1")
            .bind(enr.course_id)
            .fetch_one(&state.db)
            .await?;
        let (batch_name, batch_code): (String, String) =
            sqlx::query_as("SELECT name, batch_code FROM batches WHERE id = $1")
                .bind(enr.batch_id)
                .fetch_one(&state.db)
                .await?;
        enrolments.push(EnrolmentSummaryDto {
            enrolment: enr,
            student: student.clone(),
            course_name,
            batch_name,
            batch_code,
        });
    }

    let payments = sqlx::query_as::<_, Payment>(
        "SELECT * FROM payments WHERE student_id = $1 ORDER BY paid_at DESC",
    )
    .bind(student.id)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(ApiResponse::ok(StudentDetailDto {
        student,
        enrolments,
        payments,
    })))
}

pub async fn admin_create_student(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertStudentRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<Student>>)> {
    auth.require("students.manage")?;
    payload.validate()?;
    let student_code = format!(
        "SW-{}",
        &Uuid::new_v4().simple().to_string()[..8].to_uppercase()
    );
    let student = sqlx::query_as::<_, Student>(
        r#"
        INSERT INTO students (student_code, full_name, email, phone, audience_type, city, organization_or_college, status, internal_notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
        "#,
    )
    .bind(student_code)
    .bind(payload.full_name.trim())
    .bind(payload.email.trim().to_lowercase())
    .bind(payload.phone.trim())
    .bind(&payload.audience_type)
    .bind(payload.city.as_deref())
    .bind(payload.organization_or_college.as_deref())
    .bind(payload.status.as_deref().unwrap_or("active"))
    .bind(payload.internal_notes.as_deref())
    .fetch_one(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "student.create",
        "student",
        Some(student.id),
        serde_json::json!({"student_code": student.student_code}),
    )
    .await;

    Ok((StatusCode::CREATED, Json(ApiResponse::ok(student))))
}

pub async fn admin_update_student(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpsertStudentRequest>,
) -> AppResult<Json<ApiResponse<Student>>> {
    auth.require("students.manage")?;
    payload.validate()?;

    let student = sqlx::query_as::<_, Student>(
        r#"
        UPDATE students SET
            full_name = $2, email = $3, phone = $4, audience_type = $5,
            city = $6, organization_or_college = $7,
            status = COALESCE($8, status),
            internal_notes = $9
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.full_name.trim())
    .bind(payload.email.trim().to_lowercase())
    .bind(payload.phone.trim())
    .bind(&payload.audience_type)
    .bind(payload.city.as_deref())
    .bind(payload.organization_or_college.as_deref())
    .bind(payload.status.as_deref())
    .bind(payload.internal_notes.as_deref())
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Student not found".to_string()))?;

    Ok(Json(ApiResponse::ok(student)))
}

pub async fn admin_list_enrolments(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Query(params): Query<PaginationParams>,
) -> AppResult<Json<ApiResponse<PaginatedData<EnrolmentSummaryDto>>>> {
    auth.require("students.view")?;
    let (page, per_page, offset) = params.normalized();

    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM enrolments WHERE deleted_at IS NULL")
        .fetch_one(&state.db)
        .await?;

    let rows = sqlx::query_as::<_, Enrolment>(
        "SELECT * FROM enrolments WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT $1 OFFSET $2",
    )
    .bind(per_page)
    .bind(offset)
    .fetch_all(&state.db)
    .await?;

    let mut items = Vec::with_capacity(rows.len());
    for enr in rows {
        let student = sqlx::query_as::<_, Student>("SELECT * FROM students WHERE id = $1")
            .bind(enr.student_id)
            .fetch_one(&state.db)
            .await?;
        let course_name: String = sqlx::query_scalar("SELECT name FROM courses WHERE id = $1")
            .bind(enr.course_id)
            .fetch_one(&state.db)
            .await?;
        let (batch_name, batch_code): (String, String) =
            sqlx::query_as("SELECT name, batch_code FROM batches WHERE id = $1")
                .bind(enr.batch_id)
                .fetch_one(&state.db)
                .await?;
        items.push(EnrolmentSummaryDto {
            enrolment: enr,
            student,
            course_name,
            batch_name,
            batch_code,
        });
    }

    Ok(Json(ApiResponse::ok(PaginatedData::new(items, page, per_page, total))))
}

pub async fn admin_cancel_enrolment(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Enrolment>>> {
    auth.require("students.manage")?;
    let mut tx = state.db.begin().await?;

    let enr = sqlx::query_as::<_, Enrolment>(
        r#"
        UPDATE enrolments
        SET status = 'cancelled', cancelled_at = NOW()
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Enrolment not found".to_string()))?;

    recalculate_batch_seats_tx(&mut tx, enr.batch_id).await?;
    tx.commit().await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "enrolment.cancel",
        "enrolment",
        Some(id),
        serde_json::json!({"batch_id": enr.batch_id}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses", "batches"]).await;

    Ok(Json(ApiResponse::ok(enr)))
}

pub async fn admin_record_payment(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<RecordPaymentRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<Payment>>)> {
    auth.require("students.manage")?;
    payload.validate()?;

    if payload.amount <= Decimal::ZERO {
        return Err(AppError::BadRequest("Payment amount must be positive".to_string()));
    }

    let mut tx = state.db.begin().await?;
    let enr = sqlx::query_as::<_, Enrolment>(
        "SELECT * FROM enrolments WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
    )
    .bind(payload.enrolment_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Enrolment not found".to_string()))?;

    let new_paid = enr.amount_paid + payload.amount;
    if new_paid > enr.total_payable {
        return Err(AppError::BadRequest(
            "Payment exceeds remaining payable balance".to_string(),
        ));
    }

    let payment = sqlx::query_as::<_, Payment>(
        r#"
        INSERT INTO payments (enrolment_id, student_id, amount, currency, payment_method, transaction_reference, installment_number, status, recorded_by, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'completed', $8, $9)
        RETURNING *
        "#,
    )
    .bind(enr.id)
    .bind(enr.student_id)
    .bind(payload.amount)
    .bind(&enr.currency)
    .bind(&payload.payment_method)
    .bind(payload.transaction_reference.as_deref())
    .bind(payload.installment_number.unwrap_or(1))
    .bind(auth.user_id)
    .bind(payload.notes.as_deref())
    .fetch_one(&mut *tx)
    .await?;

    let new_pay_status = if new_paid >= enr.total_payable {
        "paid"
    } else {
        "partial"
    };

    sqlx::query("UPDATE enrolments SET amount_paid = $2, payment_status = $3 WHERE id = $1")
        .bind(enr.id)
        .bind(new_paid)
        .bind(new_pay_status)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "payment.record",
        "payment",
        Some(payment.id),
        serde_json::json!({"enrolment_id": enr.id, "amount": payload.amount}),
    )
    .await;

    Ok((StatusCode::CREATED, Json(ApiResponse::ok(payment))))
}

// ============================================================================
// COUPONS MANAGEMENT
// ============================================================================

pub async fn admin_list_coupons(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<Coupon>>>> {
    auth.require("pricing.manage")?;
    let coupons = sqlx::query_as::<_, Coupon>(
        "SELECT * FROM coupons WHERE deleted_at IS NULL ORDER BY created_at DESC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(coupons)))
}

pub async fn admin_create_coupon(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertCouponRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<Coupon>>)> {
    auth.require("pricing.manage")?;
    payload.validate()?;

    let coupon = sqlx::query_as::<_, Coupon>(
        r#"
        INSERT INTO coupons (code, description, discount_type, discount_value, max_discount_amount, min_order_amount, course_id, batch_id, max_uses, valid_from, valid_until, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10, NOW()), $11, $12)
        RETURNING *
        "#,
    )
    .bind(payload.code.trim().to_uppercase())
    .bind(payload.description.as_deref())
    .bind(&payload.discount_type)
    .bind(payload.discount_value)
    .bind(payload.max_discount_amount)
    .bind(payload.min_order_amount.unwrap_or_default())
    .bind(payload.course_id)
    .bind(payload.batch_id)
    .bind(payload.max_uses)
    .bind(payload.valid_from)
    .bind(payload.valid_until)
    .bind(payload.is_active.unwrap_or(true))
    .fetch_one(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "coupon.create",
        "coupon",
        Some(coupon.id),
        serde_json::json!({"code": coupon.code}),
    )
    .await;

    Ok((StatusCode::CREATED, Json(ApiResponse::ok(coupon))))
}

pub async fn admin_toggle_coupon(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Coupon>>> {
    auth.require("pricing.manage")?;
    let coupon = sqlx::query_as::<_, Coupon>(
        "UPDATE coupons SET is_active = NOT is_active WHERE id = $1 AND deleted_at IS NULL RETURNING *",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Coupon not found".to_string()))?;
    Ok(Json(ApiResponse::ok(coupon)))
}

pub async fn admin_delete_coupon(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("pricing.manage")?;
    sqlx::query("UPDATE coupons SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(&state.db)
        .await?;
    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}
