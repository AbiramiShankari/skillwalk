use axum::{
    body::Body,
    extract::{Path, Query, State},
    http::{header, StatusCode},
    response::Response,
    Json,
};
use chrono::NaiveDate;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    auth::AuthenticatedAdmin,
    errors::{AppError, AppResult},
    state::AppState,
    utils::{generate_pdf_bytes, generate_xlsx_bytes, ApiResponse},
};

#[derive(Debug, Deserialize)]
pub struct DateRangeQuery {
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
    pub format: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct DashboardOverviewDto {
    pub total_courses: i64,
    pub published_courses: i64,
    pub active_batches: i64,
    pub upcoming_batches: i64,
    pub total_enquiries: i64,
    pub new_enquiries: i64,
    pub total_students: i64,
    pub active_enrolments: i64,
    pub total_revenue: Decimal,
    pub pending_balance: Decimal,
    pub recent_enquiries: Vec<RecentEnquiryItem>,
    pub upcoming_batch_starts: Vec<UpcomingBatchStartItem>,
    pub admission_stats: Vec<MonthlyAdmissionStat>,
    pub enquiry_funnel: Vec<LeadStatusStat>,
}

#[derive(Debug, Serialize, ToSchema, sqlx::FromRow)]
pub struct RecentEnquiryItem {
    pub id: Uuid,
    pub student_name: String,
    pub email: String,
    pub phone: String,
    pub audience_type: String,
    pub lead_status: String,
    pub course_name: Option<String>,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Serialize, ToSchema, sqlx::FromRow)]
pub struct UpcomingBatchStartItem {
    pub id: Uuid,
    pub name: String,
    pub batch_code: String,
    pub course_name: String,
    pub start_date: NaiveDate,
    pub max_capacity: i32,
    pub available_seats: i32,
    pub status: String,
}

#[derive(Debug, Serialize, ToSchema, sqlx::FromRow)]
pub struct MonthlyAdmissionStat {
    pub month: String,
    pub enrolments: i64,
    pub revenue: Decimal,
}

#[derive(Debug, Serialize, ToSchema, sqlx::FromRow)]
pub struct LeadStatusStat {
    pub lead_status: String,
    pub count: i64,
}

pub async fn get_dashboard_overview(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Query(range): Query<DateRangeQuery>,
) -> AppResult<Json<ApiResponse<DashboardOverviewDto>>> {
    auth.require("dashboard.view")?;

    let total_courses: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM courses WHERE deleted_at IS NULL")
        .fetch_one(&state.db)
        .await?;
    let published_courses: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM courses WHERE deleted_at IS NULL AND status = 'published'",
    )
    .fetch_one(&state.db)
    .await?;
    let active_batches: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM batches WHERE deleted_at IS NULL AND status IN ('registration_open', 'filling_fast', 'ongoing')",
    )
    .fetch_one(&state.db)
    .await?;
    let upcoming_batches: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM batches WHERE deleted_at IS NULL AND status IN ('upcoming', 'registration_open', 'filling_fast') AND start_date >= CURRENT_DATE",
    )
    .fetch_one(&state.db)
    .await?;

    let total_enquiries: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*) FROM enquiries
        WHERE deleted_at IS NULL
          AND ($1::date IS NULL OR created_at::date >= $1)
          AND ($2::date IS NULL OR created_at::date <= $2)
        "#,
    )
    .bind(range.start_date)
    .bind(range.end_date)
    .fetch_one(&state.db)
    .await?;

    let new_enquiries: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM enquiries WHERE deleted_at IS NULL AND lead_status = 'new'",
    )
    .fetch_one(&state.db)
    .await?;

    let total_students: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM students WHERE deleted_at IS NULL")
        .fetch_one(&state.db)
        .await?;

    let active_enrolments: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*) FROM enrolments
        WHERE deleted_at IS NULL AND status = 'confirmed'
          AND ($1::date IS NULL OR enrolled_at::date >= $1)
          AND ($2::date IS NULL OR enrolled_at::date <= $2)
        "#,
    )
    .bind(range.start_date)
    .bind(range.end_date)
    .fetch_one(&state.db)
    .await?;

    let total_revenue: Decimal = sqlx::query_scalar(
        r#"
        SELECT COALESCE(SUM(amount), 0) FROM payments
        WHERE status = 'completed'
          AND ($1::date IS NULL OR paid_at::date >= $1)
          AND ($2::date IS NULL OR paid_at::date <= $2)
        "#,
    )
    .bind(range.start_date)
    .bind(range.end_date)
    .fetch_one(&state.db)
    .await?;

    let pending_balance: Decimal = sqlx::query_scalar(
        "SELECT COALESCE(SUM(GREATEST(total_payable - amount_paid, 0)), 0) FROM enrolments WHERE deleted_at IS NULL AND status = 'confirmed'",
    )
    .fetch_one(&state.db)
    .await?;

    let recent_enquiries = sqlx::query_as::<_, RecentEnquiryItem>(
        r#"
        SELECT e.id, e.student_name, e.email, e.phone, e.audience_type, e.lead_status,
               c.name AS course_name, e.created_at
        FROM enquiries e
        LEFT JOIN courses c ON c.id = e.interested_course_id
        WHERE e.deleted_at IS NULL
        ORDER BY e.created_at DESC
        LIMIT 8
        "#,
    )
    .fetch_all(&state.db)
    .await?;

    let upcoming_batch_starts = sqlx::query_as::<_, UpcomingBatchStartItem>(
        r#"
        SELECT b.id, b.name, b.batch_code, c.name AS course_name, b.start_date,
               b.max_capacity, b.available_seats, b.status
        FROM batches b
        JOIN courses c ON c.id = b.course_id
        WHERE b.deleted_at IS NULL AND b.start_date >= CURRENT_DATE AND b.status <> 'cancelled'
        ORDER BY b.start_date ASC
        LIMIT 8
        "#,
    )
    .fetch_all(&state.db)
    .await?;

    let admission_stats = sqlx::query_as::<_, MonthlyAdmissionStat>(
        r#"
        SELECT TO_CHAR(DATE_TRUNC('month', enrolled_at), 'YYYY-MM') AS month,
               COUNT(*) AS enrolments,
               COALESCE(SUM(amount_paid), 0) AS revenue
        FROM enrolments
        WHERE deleted_at IS NULL AND status <> 'cancelled'
          AND ($1::date IS NULL OR enrolled_at::date >= $1)
          AND ($2::date IS NULL OR enrolled_at::date <= $2)
        GROUP BY 1
        ORDER BY 1 ASC
        LIMIT 12
        "#,
    )
    .bind(range.start_date)
    .bind(range.end_date)
    .fetch_all(&state.db)
    .await?;

    let enquiry_funnel = sqlx::query_as::<_, LeadStatusStat>(
        "SELECT lead_status, COUNT(*) AS count FROM enquiries WHERE deleted_at IS NULL GROUP BY lead_status ORDER BY count DESC",
    )
    .fetch_all(&state.db)
    .await?;

    Ok(Json(ApiResponse::ok(DashboardOverviewDto {
        total_courses,
        published_courses,
        active_batches,
        upcoming_batches,
        total_enquiries,
        new_enquiries,
        total_students,
        active_enrolments,
        total_revenue,
        pending_balance,
        recent_enquiries,
        upcoming_batch_starts,
        admission_stats,
        enquiry_funnel,
    })))
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ReportPayload {
    pub report_type: String,
    pub title: String,
    pub columns: Vec<String>,
    pub rows: Vec<Vec<String>>,
}

async fn build_report_data(
    state: &AppState,
    report_type: &str,
    range: &DateRangeQuery,
) -> AppResult<ReportPayload> {
    match report_type {
        "course-performance" => {
            let rows_db = sqlx::query_as::<_, (String, String, i64, i64, Decimal)>(
                r#"
                SELECT c.name, c.status,
                       COUNT(DISTINCT b.id) AS batch_count,
                       COUNT(DISTINCT e.id) AS enrolment_count,
                       COALESCE(SUM(e.amount_paid), 0) AS revenue
                FROM courses c
                LEFT JOIN batches b ON b.course_id = c.id AND b.deleted_at IS NULL
                LEFT JOIN enrolments e ON e.course_id = c.id AND e.deleted_at IS NULL AND e.status = 'confirmed'
                  AND ($1::date IS NULL OR e.enrolled_at::date >= $1)
                  AND ($2::date IS NULL OR e.enrolled_at::date <= $2)
                WHERE c.deleted_at IS NULL
                GROUP BY c.id, c.name, c.status
                ORDER BY enrolment_count DESC
                "#,
            )
            .bind(range.start_date)
            .bind(range.end_date)
            .fetch_all(&state.db)
            .await?;

            Ok(ReportPayload {
                report_type: report_type.to_string(),
                title: "Course Performance Report".to_string(),
                columns: vec!["Course".into(), "Status".into(), "Batches".into(), "Enrolments".into(), "Collected Revenue".into()],
                rows: rows_db
                    .into_iter()
                    .map(|r| vec![r.0, r.1, r.2.to_string(), r.3.to_string(), r.4.to_string()])
                    .collect(),
            })
        }
        "batch-admissions" => {
            let rows_db = sqlx::query_as::<_, (String, String, String, NaiveDate, i32, i32, String)>(
                r#"
                SELECT b.batch_code, b.name, c.name, b.start_date, b.max_capacity, b.available_seats, b.status
                FROM batches b
                JOIN courses c ON c.id = b.course_id
                WHERE b.deleted_at IS NULL
                  AND ($1::date IS NULL OR b.start_date >= $1)
                  AND ($2::date IS NULL OR b.start_date <= $2)
                ORDER BY b.start_date DESC
                "#,
            )
            .bind(range.start_date)
            .bind(range.end_date)
            .fetch_all(&state.db)
            .await?;

            Ok(ReportPayload {
                report_type: report_type.to_string(),
                title: "Batch-wise Admissions Report".to_string(),
                columns: vec!["Batch Code".into(), "Batch Name".into(), "Course".into(), "Start Date".into(), "Enrolled".into(), "Available".into(), "Status".into()],
                rows: rows_db
                    .into_iter()
                    .map(|r| {
                        let enrolled = (r.4 - r.5).max(0);
                        vec![r.0, r.1, r.2, r.3.to_string(), enrolled.to_string(), r.5.to_string(), r.6]
                    })
                    .collect(),
            })
        }
        "student-registrations" => {
            let rows_db = sqlx::query_as::<_, (String, String, String, String, String, NaiveDate)>(
                r#"
                SELECT s.student_code, s.full_name, s.email, c.name, b.batch_code, e.enrolled_at::date
                FROM enrolments e
                JOIN students s ON s.id = e.student_id
                JOIN courses c ON c.id = e.course_id
                JOIN batches b ON b.id = e.batch_id
                WHERE e.deleted_at IS NULL
                  AND ($1::date IS NULL OR e.enrolled_at::date >= $1)
                  AND ($2::date IS NULL OR e.enrolled_at::date <= $2)
                ORDER BY e.enrolled_at DESC
                "#,
            )
            .bind(range.start_date)
            .bind(range.end_date)
            .fetch_all(&state.db)
            .await?;

            Ok(ReportPayload {
                report_type: report_type.to_string(),
                title: "Student Registrations Report".to_string(),
                columns: vec!["Student Code".into(), "Name".into(), "Email".into(), "Course".into(), "Batch".into(), "Enrolled Date".into()],
                rows: rows_db
                    .into_iter()
                    .map(|r| vec![r.0, r.1, r.2, r.3, r.4, r.5.to_string()])
                    .collect(),
            })
        }
        "enquiry-conversion" => {
            let rows_db = sqlx::query_as::<_, (String, i64)>(
                r#"
                SELECT lead_status, COUNT(*)
                FROM enquiries
                WHERE deleted_at IS NULL
                  AND ($1::date IS NULL OR created_at::date >= $1)
                  AND ($2::date IS NULL OR created_at::date <= $2)
                GROUP BY lead_status
                ORDER BY COUNT(*) DESC
                "#,
            )
            .bind(range.start_date)
            .bind(range.end_date)
            .fetch_all(&state.db)
            .await?;

            let total: i64 = rows_db.iter().map(|r| r.1).sum();
            Ok(ReportPayload {
                report_type: report_type.to_string(),
                title: "Enquiry Conversion Report".to_string(),
                columns: vec!["Lead Status".into(), "Count".into(), "Share (%)".into()],
                rows: rows_db
                    .into_iter()
                    .map(|r| {
                        let pct = if total > 0 { (r.1 as f64 / total as f64) * 100.0 } else { 0.0 };
                        vec![r.0, r.1.to_string(), format!("{pct:.1}%")]
                    })
                    .collect(),
            })
        }
        "revenue" => {
            let rows_db = sqlx::query_as::<_, (String, String, Decimal, String, String, NaiveDate)>(
                r#"
                SELECT e.enrolment_number, s.full_name, p.amount, p.currency, p.payment_method, p.paid_at::date
                FROM payments p
                JOIN enrolments e ON e.id = p.enrolment_id
                JOIN students s ON s.id = p.student_id
                WHERE p.status = 'completed'
                  AND ($1::date IS NULL OR p.paid_at::date >= $1)
                  AND ($2::date IS NULL OR p.paid_at::date <= $2)
                ORDER BY p.paid_at DESC
                "#,
            )
            .bind(range.start_date)
            .bind(range.end_date)
            .fetch_all(&state.db)
            .await?;

            Ok(ReportPayload {
                report_type: report_type.to_string(),
                title: "Revenue Report".to_string(),
                columns: vec!["Enrolment #".into(), "Student".into(), "Amount".into(), "Currency".into(), "Method".into(), "Paid Date".into()],
                rows: rows_db
                    .into_iter()
                    .map(|r| vec![r.0, r.1, r.2.to_string(), r.3, r.4, r.5.to_string()])
                    .collect(),
            })
        }
        "pending-payments" => {
            let rows_db = sqlx::query_as::<_, (String, String, String, Decimal, Decimal, String)>(
                r#"
                SELECT e.enrolment_number, s.full_name, c.name, e.total_payable, (e.total_payable - e.amount_paid) AS due, e.currency
                FROM enrolments e
                JOIN students s ON s.id = e.student_id
                JOIN courses c ON c.id = e.course_id
                WHERE e.deleted_at IS NULL AND e.status = 'confirmed' AND e.total_payable > e.amount_paid
                ORDER BY due DESC
                "#,
            )
            .fetch_all(&state.db)
            .await?;

            Ok(ReportPayload {
                report_type: report_type.to_string(),
                title: "Pending Payments Report".to_string(),
                columns: vec!["Enrolment #".into(), "Student".into(), "Course".into(), "Total Payable".into(), "Pending Balance".into(), "Currency".into()],
                rows: rows_db
                    .into_iter()
                    .map(|r| vec![r.0, r.1, r.2, r.3.to_string(), r.4.to_string(), r.5])
                    .collect(),
            })
        }
        "upcoming-batches" => {
            let rows_db = sqlx::query_as::<_, (String, String, String, NaiveDate, String, i32)>(
                r#"
                SELECT b.batch_code, b.name, c.name, b.start_date, b.learning_mode, b.available_seats
                FROM batches b
                JOIN courses c ON c.id = b.course_id
                WHERE b.deleted_at IS NULL AND b.start_date >= CURRENT_DATE AND b.status <> 'cancelled'
                ORDER BY b.start_date ASC
                "#,
            )
            .fetch_all(&state.db)
            .await?;

            Ok(ReportPayload {
                report_type: report_type.to_string(),
                title: "Upcoming Batches Report".to_string(),
                columns: vec!["Batch Code".into(), "Batch Name".into(), "Course".into(), "Start Date".into(), "Mode".into(), "Available Seats".into()],
                rows: rows_db
                    .into_iter()
                    .map(|r| vec![r.0, r.1, r.2, r.3.to_string(), r.4, r.5.to_string()])
                    .collect(),
            })
        }
        "trainer-assignments" => {
            let rows_db = sqlx::query_as::<_, (String, String, String, String, String, NaiveDate)>(
                r#"
                SELECT t.full_name, t.availability_status, b.batch_code, c.name, tb.role, b.start_date
                FROM trainer_batches tb
                JOIN trainers t ON t.id = tb.trainer_id
                JOIN batches b ON b.id = tb.batch_id
                JOIN courses c ON c.id = b.course_id
                WHERE t.deleted_at IS NULL AND b.deleted_at IS NULL
                ORDER BY b.start_date DESC
                "#,
            )
            .fetch_all(&state.db)
            .await?;

            Ok(ReportPayload {
                report_type: report_type.to_string(),
                title: "Trainer Assignments Report".to_string(),
                columns: vec!["Trainer".into(), "Availability".into(), "Batch Code".into(), "Course".into(), "Role".into(), "Batch Start".into()],
                rows: rows_db
                    .into_iter()
                    .map(|r| vec![r.0, r.1, r.2, r.3, r.4, r.5.to_string()])
                    .collect(),
            })
        }
        _ => Err(AppError::BadRequest(format!("Unknown report type: {report_type}"))),
    }
}

pub async fn get_report(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(report_type): Path<String>,
    Query(range): Query<DateRangeQuery>,
) -> AppResult<Json<ApiResponse<ReportPayload>>> {
    auth.require("reports.view")?;
    let payload = build_report_data(&state, &report_type, &range).await?;
    Ok(Json(ApiResponse::ok(payload)))
}

pub async fn export_report(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(report_type): Path<String>,
    Query(range): Query<DateRangeQuery>,
) -> AppResult<Response> {
    auth.require("reports.view")?;
    let data = build_report_data(&state, &report_type, &range).await?;
    let headers_ref: Vec<&str> = data.columns.iter().map(|s| s.as_str()).collect();
    let format = range.format.as_deref().unwrap_or("xlsx").to_lowercase();

    if format == "pdf" {
        let bytes = generate_pdf_bytes(&data.title, &headers_ref, &data.rows);
        Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "application/pdf")
            .header(
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"skillwalk-{report_type}.pdf\""),
            )
            .body(Body::from(bytes))
            .map_err(|e| AppError::Internal(format!("PDF response error: {e}")))
    } else {
        let bytes = generate_xlsx_bytes("Report", &headers_ref, &data.rows)?;
        Response::builder()
            .status(StatusCode::OK)
            .header(
                header::CONTENT_TYPE,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
            .header(
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"skillwalk-{report_type}.xlsx\""),
            )
            .body(Body::from(bytes))
            .map_err(|e| AppError::Internal(format!("Excel response error: {e}")))
    }
}
