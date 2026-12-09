use chrono::Utc;
use rust_decimal::Decimal;
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    errors::{AppError, AppResult},
    models::{Batch, Coupon, Course, Enrolment, Student},
    services::pricing::{compute_price_breakdown, PriceBreakdown},
};

pub struct CreateEnrolmentCommand {
    pub full_name: String,
    pub email: String,
    pub phone: String,
    pub audience_type: String,
    pub city: Option<String>,
    pub organization_or_college: Option<String>,
    pub batch_id: Uuid,
    pub coupon_code: Option<String>,
    pub payment_plan: String,
    pub initial_payment_amount: Option<Decimal>,
    pub payment_method: Option<String>,
    pub transaction_reference: Option<String>,
    pub notes: Option<String>,
    pub recorded_by: Option<Uuid>,
    pub confirm_immediately: bool,
}

pub struct EnrolmentCreationResult {
    pub enrolment: Enrolment,
    pub student: Student,
    pub pricing: PriceBreakdown,
}

/// Executes student upsert + batch seat lock + backend pricing calculation + enrolment + seat recalculation
/// inside a single ACID PostgreSQL transaction to strictly prevent overbooking.
pub async fn create_enrolment_transactional(
    pool: &PgPool,
    cmd: CreateEnrolmentCommand,
) -> AppResult<EnrolmentCreationResult> {
    let mut tx = pool.begin().await?;

    // Lock batch row FOR UPDATE so concurrent enrolments serialize cleanly
    let batch = sqlx::query_as::<_, Batch>(
        "SELECT * FROM batches WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
    )
    .bind(cmd.batch_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Selected batch was not found".to_string()))?;

    let course = sqlx::query_as::<_, Course>(
        "SELECT * FROM courses WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(batch.course_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Associated course was not found".to_string()))?;

    // Only allow public enrolments for published courses & open batches unless admin-confirmed
    if cmd.recorded_by.is_none() && course.status != "published" {
        return Err(AppError::BadRequest(
            "This course is not currently open for public registration".to_string(),
        ));
    }

    if !matches!(
        batch.status.as_str(),
        "upcoming" | "registration_open" | "filling_fast"
    ) && cmd.recorded_by.is_none()
    {
        return Err(AppError::BadRequest(format!(
            "Registration is not open for this batch (current status: {})",
            batch.status
        )));
    }

    if batch.registration_status == "closed" && cmd.recorded_by.is_none() {
        return Err(AppError::BadRequest(
            "Registration for this batch has closed".to_string(),
        ));
    }

    // Count confirmed enrolments directly inside transaction to guarantee no overbooking
    let confirmed_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM enrolments WHERE batch_id = $1 AND status = 'confirmed' AND deleted_at IS NULL",
    )
    .bind(batch.id)
    .fetch_one(&mut *tx)
    .await?;

    if confirmed_count >= batch.max_capacity as i64 {
        return Err(AppError::Conflict(
            "This batch is already at maximum capacity. No seats available.".to_string(),
        ));
    }

    // Validate optional coupon inside transaction
    let coupon = if let Some(ref code) = cmd.coupon_code {
        let trimmed = code.trim().to_uppercase();
        if trimmed.is_empty() {
            None
        } else {
            let found = sqlx::query_as::<_, Coupon>(
                "SELECT * FROM coupons WHERE UPPER(code) = $1 AND deleted_at IS NULL FOR UPDATE",
            )
            .bind(&trimmed)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(|| AppError::BadRequest("Invalid coupon code".to_string()))?;
            Some(found)
        }
    } else {
        None
    };

    let now = Utc::now();
    let pricing = compute_price_breakdown(&course, Some(&batch), coupon.as_ref(), now)?;

    // Upsert student by normalized email
    let normalized_email = cmd.email.trim().to_lowercase();
    let existing_student = sqlx::query_as::<_, Student>(
        "SELECT * FROM students WHERE LOWER(email) = $1 AND deleted_at IS NULL",
    )
    .bind(&normalized_email)
    .fetch_optional(&mut *tx)
    .await?;

    let student = if let Some(st) = existing_student {
        sqlx::query_as::<_, Student>(
            r#"
            UPDATE students
            SET full_name = $2, phone = $3, audience_type = $4,
                city = COALESCE($5, city),
                organization_or_college = COALESCE($6, organization_or_college)
            WHERE id = $1
            RETURNING *
            "#,
        )
        .bind(st.id)
        .bind(cmd.full_name.trim())
        .bind(cmd.phone.trim())
        .bind(&cmd.audience_type)
        .bind(cmd.city.as_deref())
        .bind(cmd.organization_or_college.as_deref())
        .fetch_one(&mut *tx)
        .await?
    } else {
        let student_code = format!(
            "SW-{}",
            &Uuid::new_v4().simple().to_string()[..8].to_uppercase()
        );
        sqlx::query_as::<_, Student>(
            r#"
            INSERT INTO students (student_code, full_name, email, phone, audience_type, city, organization_or_college)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
            "#,
        )
        .bind(student_code)
        .bind(cmd.full_name.trim())
        .bind(&normalized_email)
        .bind(cmd.phone.trim())
        .bind(&cmd.audience_type)
        .bind(cmd.city.as_deref())
        .bind(cmd.organization_or_college.as_deref())
        .fetch_one(&mut *tx)
        .await?
    };

    // Prevent duplicate active enrolment in same batch
    let duplicate_enrolment: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM enrolments WHERE student_id = $1 AND batch_id = $2 AND status IN ('pending', 'confirmed', 'waitlisted') AND deleted_at IS NULL",
    )
    .bind(student.id)
    .bind(batch.id)
    .fetch_one(&mut *tx)
    .await?;

    if duplicate_enrolment > 0 {
        return Err(AppError::Conflict(
            "This student already has an active enrolment for this batch".to_string(),
        ));
    }

    let initial_paid = cmd.initial_payment_amount.unwrap_or(Decimal::ZERO).max(Decimal::ZERO);
    if initial_paid > pricing.final_payable {
        return Err(AppError::BadRequest(
            "Initial payment cannot exceed total payable amount".to_string(),
        ));
    }

    let payment_status = if initial_paid == Decimal::ZERO {
        "pending"
    } else if initial_paid >= pricing.final_payable {
        "paid"
    } else {
        "partial"
    };

    let status = if cmd.confirm_immediately {
        "confirmed"
    } else {
        "confirmed"
    };

    let enrolment_number = format!(
        "ENR-{}-{}",
        now.format("%Y%m%d"),
        &Uuid::new_v4().simple().to_string()[..6].to_uppercase()
    );

    let enrolment = sqlx::query_as::<_, Enrolment>(
        r#"
        INSERT INTO enrolments (
            enrolment_number, student_id, course_id, batch_id, coupon_id,
            base_amount, discount_amount, coupon_discount_amount, tax_amount, registration_fee,
            total_payable, amount_paid, currency, payment_plan, payment_status, status,
            confirmed_at, notes
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
        RETURNING *
        "#,
    )
    .bind(&enrolment_number)
    .bind(student.id)
    .bind(course.id)
    .bind(batch.id)
    .bind(pricing.coupon_id)
    .bind(pricing.original_price)
    .bind(pricing.course_or_batch_discount)
    .bind(pricing.coupon_discount)
    .bind(pricing.tax_amount)
    .bind(pricing.registration_fee)
    .bind(pricing.final_payable)
    .bind(initial_paid)
    .bind(&pricing.currency)
    .bind(&cmd.payment_plan)
    .bind(payment_status)
    .bind(status)
    .bind(Some(now))
    .bind(cmd.notes.as_deref())
    .fetch_one(&mut *tx)
    .await?;

    if initial_paid > Decimal::ZERO {
        sqlx::query(
            r#"
            INSERT INTO payments (enrolment_id, student_id, amount, currency, payment_method, transaction_reference, installment_number, status, recorded_by, notes)
            VALUES ($1, $2, $3, $4, $5, $6, 1, 'completed', $7, 'Initial payment recorded during enrolment')
            "#,
        )
        .bind(enrolment.id)
        .bind(student.id)
        .bind(initial_paid)
        .bind(&pricing.currency)
        .bind(cmd.payment_method.as_deref().unwrap_or("online_gateway"))
        .bind(cmd.transaction_reference.as_deref())
        .bind(cmd.recorded_by)
        .execute(&mut *tx)
        .await?;
    }

    if let Some(c) = coupon {
        sqlx::query("UPDATE coupons SET used_count = used_count + 1 WHERE id = $1")
            .bind(c.id)
            .execute(&mut *tx)
            .await?;
    }

    recalculate_batch_seats_tx(&mut tx, batch.id).await?;
    tx.commit().await?;

    Ok(EnrolmentCreationResult {
        enrolment,
        student,
        pricing,
    })
}

pub async fn recalculate_batch_seats_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    batch_id: Uuid,
) -> AppResult<()> {
    let batch = sqlx::query_as::<_, Batch>(
        "SELECT * FROM batches WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
    )
    .bind(batch_id)
    .fetch_optional(&mut **tx)
    .await?;

    let Some(batch) = batch else {
        return Ok(());
    };

    let confirmed_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM enrolments WHERE batch_id = $1 AND status = 'confirmed' AND deleted_at IS NULL",
    )
    .bind(batch_id)
    .fetch_one(&mut **tx)
    .await?;

    let available = (batch.max_capacity as i64 - confirmed_count).max(0) as i32;
    let mut new_status = batch.status.clone();
    let mut new_reg_status = batch.registration_status.clone();

    if matches!(
        batch.status.as_str(),
        "registration_open" | "filling_fast" | "full" | "upcoming"
    ) {
        if available == 0 {
            new_status = "full".to_string();
            new_reg_status = "closed".to_string();
        } else if batch.status == "full" {
            new_status = "registration_open".to_string();
            new_reg_status = "open".to_string();
        } else if batch.max_capacity > 0 && (available * 100 / batch.max_capacity) <= 20 {
            if batch.status == "registration_open" {
                new_status = "filling_fast".to_string();
                new_reg_status = "closing_soon".to_string();
            }
        } else if batch.status == "filling_fast" {
            new_status = "registration_open".to_string();
            new_reg_status = "open".to_string();
        }
    }

    sqlx::query(
        "UPDATE batches SET available_seats = $2, status = $3, registration_status = $4 WHERE id = $1",
    )
    .bind(batch_id)
    .bind(available)
    .bind(new_status)
    .bind(new_reg_status)
    .execute(&mut **tx)
    .await?;

    Ok(())
}
