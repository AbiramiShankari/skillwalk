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
        CourseFilterParams, PublicCourseDetail, PublicCourseListItem, PublicCurriculumModule,
        PublishCourseRequest, UpsertCategoryRequest, UpsertCourseRequest,
    },
    errors::{AppError, AppResult},
    handlers::batches::hydrate_batch_summaries,
    middleware::{record_audit_log, trigger_frontend_revalidation},
    models::{Batch, Course, CourseCategory, CurriculumLesson, CurriculumModule, Trainer},
    services::pricing::compute_price_breakdown,
    state::AppState,
    utils::{make_slug, ApiResponse, PaginatedData},
};

#[utoipa::path(
    get,
    path = "/api/v1/categories",
    responses((status = 200, description = "Active course categories")),
    tag = "Public Courses"
)]
pub async fn list_public_categories(
    State(state): State<AppState>,
) -> AppResult<Json<ApiResponse<Vec<CourseCategory>>>> {
    let items = sqlx::query_as::<_, CourseCategory>(
        "SELECT * FROM course_categories WHERE deleted_at IS NULL AND is_active = TRUE ORDER BY sort_order ASC, name ASC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(items)))
}

#[utoipa::path(
    get,
    path = "/api/v1/courses",
    responses((status = 200, description = "Published courses with pricing and upcoming batches")),
    tag = "Public Courses"
)]
pub async fn list_public_courses(
    State(state): State<AppState>,
    Query(params): Query<CourseFilterParams>,
) -> AppResult<Json<ApiResponse<PaginatedData<PublicCourseListItem>>>> {
    let page = params.page.unwrap_or(1).max(1);
    let per_page = params.per_page.unwrap_or(20).clamp(1, 50);
    let offset = (page - 1) * per_page;

    let mut count_qb: QueryBuilder<Postgres> = QueryBuilder::new(
        "SELECT COUNT(*) FROM courses c LEFT JOIN course_categories cat ON cat.id = c.category_id WHERE c.deleted_at IS NULL AND c.status = 'published'",
    );
    let mut list_qb: QueryBuilder<Postgres> = QueryBuilder::new(
        "SELECT c.* FROM courses c LEFT JOIN course_categories cat ON cat.id = c.category_id WHERE c.deleted_at IS NULL AND c.status = 'published'",
    );

    if let Some(ref search) = params.search {
        let s = search.trim();
        if !s.is_empty() {
            let pattern = format!("%{s}%");
            count_qb
                .push(" AND (c.name ILIKE ")
                .push_bind(pattern.clone())
                .push(" OR c.short_description ILIKE ")
                .push_bind(pattern.clone())
                .push(")");
            list_qb
                .push(" AND (c.name ILIKE ")
                .push_bind(pattern.clone())
                .push(" OR c.short_description ILIKE ")
                .push_bind(pattern)
                .push(")");
        }
    }

    if let Some(ref audience) = params.audience {
        let aud = audience.trim();
        if !aud.is_empty() && aud != "all" {
            count_qb
                .push(" AND (c.target_audience = ")
                .push_bind(aud.to_string())
                .push(" OR c.target_audience = 'all')");
            list_qb
                .push(" AND (c.target_audience = ")
                .push_bind(aud.to_string())
                .push(" OR c.target_audience = 'all')");
        }
    }

    if let Some(category_id) = params.category_id {
        count_qb.push(" AND c.category_id = ").push_bind(category_id);
        list_qb.push(" AND c.category_id = ").push_bind(category_id);
    }

    if let Some(ref category_slug) = params.category_slug {
        if !category_slug.trim().is_empty() {
            count_qb.push(" AND LOWER(cat.slug) = LOWER(").push_bind(category_slug.trim().to_string()).push(")");
            list_qb.push(" AND LOWER(cat.slug) = LOWER(").push_bind(category_slug.trim().to_string()).push(")");
        }
    }

    if let Some(ref mode) = params.learning_mode {
        if !mode.trim().is_empty() {
            count_qb.push(" AND c.learning_mode = ").push_bind(mode.trim().to_string());
            list_qb.push(" AND c.learning_mode = ").push_bind(mode.trim().to_string());
        }
    }

    if let Some(ref level) = params.level {
        if !level.trim().is_empty() {
            count_qb.push(" AND c.level = ").push_bind(level.trim().to_string());
            list_qb.push(" AND c.level = ").push_bind(level.trim().to_string());
        }
    }

    if let Some(featured) = params.featured {
        count_qb.push(" AND c.is_featured = ").push_bind(featured);
        list_qb.push(" AND c.is_featured = ").push_bind(featured);
    }

    let total: i64 = count_qb.build_query_scalar().fetch_one(&state.db).await?;

    let order_clause = match params.sort.as_deref() {
        Some("price_asc") => " ORDER BY c.standard_price ASC",
        Some("price_desc") => " ORDER BY c.standard_price DESC",
        Some("newest") => " ORDER BY c.published_at DESC NULLS LAST, c.created_at DESC",
        _ => " ORDER BY c.is_featured DESC, c.published_at DESC NULLS LAST, c.created_at DESC",
    };
    list_qb
        .push(order_clause)
        .push(" LIMIT ")
        .push_bind(per_page)
        .push(" OFFSET ")
        .push_bind(offset);

    let courses = list_qb.build_query_as::<Course>().fetch_all(&state.db).await?;
    let now = Utc::now();
    let mut items = Vec::with_capacity(courses.len());

    for course in courses {
        let category = if let Some(cat_id) = course.category_id {
            sqlx::query_as::<_, CourseCategory>(
                "SELECT * FROM course_categories WHERE id = $1 AND deleted_at IS NULL",
            )
            .bind(cat_id)
            .fetch_optional(&state.db)
            .await?
        } else {
            None
        };

        let batches = sqlx::query_as::<_, Batch>(
            r#"
            SELECT * FROM batches
            WHERE course_id = $1 AND deleted_at IS NULL
              AND status IN ('upcoming', 'registration_open', 'filling_fast', 'full')
            ORDER BY start_date ASC
            LIMIT 4
            "#,
        )
        .bind(course.id)
        .fetch_all(&state.db)
        .await?;

        let total_available_seats: i64 = batches.iter().map(|b| b.available_seats as i64).sum();
        let pricing = compute_price_breakdown(&course, None, None, now)?;
        let upcoming_batches = hydrate_batch_summaries(&state, &course, batches).await?;

        items.push(PublicCourseListItem {
            course,
            category,
            pricing,
            upcoming_batches,
            total_available_seats,
        });
    }

    Ok(Json(ApiResponse::ok(PaginatedData::new(items, page, per_page, total))))
}

#[utoipa::path(
    get,
    path = "/api/v1/courses/{id_or_slug}",
    params(("id_or_slug" = String, Path, description = "Course UUID or slug")),
    responses((status = 200, description = "Full published course details")),
    tag = "Public Courses"
)]
pub async fn get_public_course(
    State(state): State<AppState>,
    Path(id_or_slug): Path<String>,
) -> AppResult<Json<ApiResponse<PublicCourseDetail>>> {
    let course = if let Ok(uuid) = Uuid::parse_str(&id_or_slug) {
        sqlx::query_as::<_, Course>(
            "SELECT * FROM courses WHERE id = $1 AND status = 'published' AND deleted_at IS NULL",
        )
        .bind(uuid)
        .fetch_optional(&state.db)
        .await?
    } else {
        sqlx::query_as::<_, Course>(
            "SELECT * FROM courses WHERE LOWER(slug) = LOWER($1) AND status = 'published' AND deleted_at IS NULL",
        )
        .bind(&id_or_slug)
        .fetch_optional(&state.db)
        .await?
    }
    .ok_or_else(|| AppError::NotFound("Course not found".to_string()))?;

    let category = if let Some(cat_id) = course.category_id {
        sqlx::query_as::<_, CourseCategory>(
            "SELECT * FROM course_categories WHERE id = $1 AND deleted_at IS NULL",
        )
        .bind(cat_id)
        .fetch_optional(&state.db)
        .await?
    } else {
        None
    };

    let raw_batches = sqlx::query_as::<_, Batch>(
        r#"
        SELECT * FROM batches
        WHERE course_id = $1 AND deleted_at IS NULL
          AND status IN ('upcoming', 'registration_open', 'filling_fast', 'full', 'ongoing')
        ORDER BY start_date ASC
        "#,
    )
    .bind(course.id)
    .fetch_all(&state.db)
    .await?;

    let batches = hydrate_batch_summaries(&state, &course, raw_batches).await?;
    let pricing = compute_price_breakdown(&course, None, None, Utc::now())?;

    let modules = sqlx::query_as::<_, CurriculumModule>(
        "SELECT * FROM curriculum_modules WHERE course_id = $1 AND is_published = TRUE AND deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC",
    )
    .bind(course.id)
    .fetch_all(&state.db)
    .await?;

    let mut curriculum = Vec::with_capacity(modules.len());
    for module in modules {
        let lessons = sqlx::query_as::<_, CurriculumLesson>(
            "SELECT * FROM curriculum_lessons WHERE module_id = $1 AND is_published = TRUE AND deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC",
        )
        .bind(module.id)
        .fetch_all(&state.db)
        .await?;
        curriculum.push(PublicCurriculumModule { module, lessons });
    }

    let trainers = sqlx::query_as::<_, Trainer>(
        r#"
        SELECT DISTINCT t.*
        FROM trainers t
        JOIN trainer_batches tb ON tb.trainer_id = t.id
        JOIN batches b ON b.id = tb.batch_id
        WHERE b.course_id = $1 AND b.deleted_at IS NULL AND t.deleted_at IS NULL AND t.is_active = TRUE
        ORDER BY t.full_name ASC
        "#,
    )
    .bind(course.id)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(ApiResponse::ok(PublicCourseDetail {
        course,
        category,
        pricing,
        batches,
        curriculum,
        trainers,
    })))
}

// ============================================================================
// ADMIN COURSE & CATEGORY HANDLERS
// ============================================================================

pub async fn admin_list_courses(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Query(params): Query<CourseFilterParams>,
) -> AppResult<Json<ApiResponse<PaginatedData<Course>>>> {
    auth.require("courses.view")?;
    let page = params.page.unwrap_or(1).max(1);
    let per_page = params.per_page.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * per_page;

    let mut count_qb: QueryBuilder<Postgres> =
        QueryBuilder::new("SELECT COUNT(*) FROM courses WHERE deleted_at IS NULL");
    let mut list_qb: QueryBuilder<Postgres> =
        QueryBuilder::new("SELECT * FROM courses WHERE deleted_at IS NULL");

    if let Some(ref search) = params.search {
        let s = search.trim();
        if !s.is_empty() {
            let pattern = format!("%{s}%");
            count_qb
                .push(" AND (name ILIKE ")
                .push_bind(pattern.clone())
                .push(" OR slug ILIKE ")
                .push_bind(pattern.clone())
                .push(")");
            list_qb
                .push(" AND (name ILIKE ")
                .push_bind(pattern.clone())
                .push(" OR slug ILIKE ")
                .push_bind(pattern)
                .push(")");
        }
    }
    if let Some(ref status) = params.status {
        if !status.trim().is_empty() {
            count_qb.push(" AND status = ").push_bind(status.trim().to_string());
            list_qb.push(" AND status = ").push_bind(status.trim().to_string());
        }
    }
    if let Some(ref audience) = params.audience {
        if !audience.trim().is_empty() {
            count_qb.push(" AND target_audience = ").push_bind(audience.trim().to_string());
            list_qb.push(" AND target_audience = ").push_bind(audience.trim().to_string());
        }
    }
    if let Some(cat_id) = params.category_id {
        count_qb.push(" AND category_id = ").push_bind(cat_id);
        list_qb.push(" AND category_id = ").push_bind(cat_id);
    }

    let total: i64 = count_qb.build_query_scalar().fetch_one(&state.db).await?;
    list_qb
        .push(" ORDER BY updated_at DESC LIMIT ")
        .push_bind(per_page)
        .push(" OFFSET ")
        .push_bind(offset);

    let courses = list_qb.build_query_as::<Course>().fetch_all(&state.db).await?;
    Ok(Json(ApiResponse::ok(PaginatedData::new(courses, page, per_page, total))))
}

pub async fn admin_get_course(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Course>>> {
    auth.require("courses.view")?;
    let course = sqlx::query_as::<_, Course>(
        "SELECT * FROM courses WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Course not found".to_string()))?;

    Ok(Json(ApiResponse::ok(course)))
}

#[utoipa::path(
    post,
    path = "/api/v1/admin/courses",
    request_body = UpsertCourseRequest,
    responses((status = 201, description = "Created course")),
    tag = "Admin Courses"
)]
pub async fn admin_create_course(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertCourseRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<Course>>)> {
    auth.require("courses.manage")?;
    payload.validate()?;

    let slug_val = payload
        .slug
        .as_deref()
        .map(make_slug)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| make_slug(&payload.name));

    let status = payload.status.as_deref().unwrap_or("draft");
    let published_at = if status == "published" {
        Some(Utc::now())
    } else {
        None
    };

    let course = sqlx::query_as::<_, Course>(
        r#"
        INSERT INTO courses (
            category_id, name, slug, short_description, full_description,
            target_audience, level, duration_label, duration_hours, learning_mode,
            language, thumbnail_url, banner_url, learning_outcomes, prerequisites,
            eligibility, certificate_available, is_featured, status, seo_title, seo_description,
            standard_price, discount_amount, discount_percentage, registration_fee,
            installment_options, currency, tax_rate, offer_title, offer_valid_until,
            published_at, created_by
        )
        VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
            $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32
        )
        RETURNING *
        "#,
    )
    .bind(payload.category_id)
    .bind(payload.name.trim())
    .bind(&slug_val)
    .bind(payload.short_description.trim())
    .bind(payload.full_description.trim())
    .bind(&payload.target_audience)
    .bind(&payload.level)
    .bind(payload.duration_label.trim())
    .bind(payload.duration_hours)
    .bind(&payload.learning_mode)
    .bind(payload.language.as_deref().unwrap_or("English"))
    .bind(payload.thumbnail_url.as_deref())
    .bind(payload.banner_url.as_deref())
    .bind(serde_json::json!(payload.learning_outcomes.unwrap_or_default()))
    .bind(serde_json::json!(payload.prerequisites.unwrap_or_default()))
    .bind(payload.eligibility.as_deref())
    .bind(payload.certificate_available.unwrap_or(true))
    .bind(payload.is_featured.unwrap_or(false))
    .bind(status)
    .bind(payload.seo_title.as_deref())
    .bind(payload.seo_description.as_deref())
    .bind(payload.standard_price)
    .bind(payload.discount_amount.unwrap_or_default())
    .bind(payload.discount_percentage.unwrap_or_default())
    .bind(payload.registration_fee.unwrap_or_default())
    .bind(payload.installment_options.unwrap_or_else(|| serde_json::json!([])))
    .bind(payload.currency.as_deref().unwrap_or("INR"))
    .bind(payload.tax_rate.unwrap_or_default())
    .bind(payload.offer_title.as_deref())
    .bind(payload.offer_valid_until)
    .bind(published_at)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "course.create",
        "course",
        Some(course.id),
        serde_json::json!({"name": course.name, "slug": course.slug}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses"]).await;

    Ok((StatusCode::CREATED, Json(ApiResponse::with_message(course, "Course created"))))
}

#[utoipa::path(
    put,
    path = "/api/v1/admin/courses/{id}",
    request_body = UpsertCourseRequest,
    responses((status = 200, description = "Updated course")),
    tag = "Admin Courses"
)]
pub async fn admin_update_course(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpsertCourseRequest>,
) -> AppResult<Json<ApiResponse<Course>>> {
    auth.require("courses.manage")?;
    payload.validate()?;

    let slug_val = payload
        .slug
        .as_deref()
        .map(make_slug)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| make_slug(&payload.name));

    let course = sqlx::query_as::<_, Course>(
        r#"
        UPDATE courses SET
            category_id = $2, name = $3, slug = $4, short_description = $5, full_description = $6,
            target_audience = $7, level = $8, duration_label = $9, duration_hours = $10,
            learning_mode = $11, language = COALESCE($12, language),
            thumbnail_url = $13, banner_url = $14,
            learning_outcomes = COALESCE($15, learning_outcomes),
            prerequisites = COALESCE($16, prerequisites),
            eligibility = $17,
            certificate_available = COALESCE($18, certificate_available),
            is_featured = COALESCE($19, is_featured),
            status = COALESCE($20, status),
            seo_title = $21, seo_description = $22,
            standard_price = $23,
            discount_amount = COALESCE($24, discount_amount),
            discount_percentage = COALESCE($25, discount_percentage),
            registration_fee = COALESCE($26, registration_fee),
            installment_options = COALESCE($27, installment_options),
            currency = COALESCE($28, currency),
            tax_rate = COALESCE($29, tax_rate),
            offer_title = $30, offer_valid_until = $31,
            published_at = CASE WHEN $20 = 'published' AND published_at IS NULL THEN NOW() ELSE published_at END
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.category_id)
    .bind(payload.name.trim())
    .bind(&slug_val)
    .bind(payload.short_description.trim())
    .bind(payload.full_description.trim())
    .bind(&payload.target_audience)
    .bind(&payload.level)
    .bind(payload.duration_label.trim())
    .bind(payload.duration_hours)
    .bind(&payload.learning_mode)
    .bind(payload.language.as_deref())
    .bind(payload.thumbnail_url.as_deref())
    .bind(payload.banner_url.as_deref())
    .bind(payload.learning_outcomes.map(|v| serde_json::json!(v)))
    .bind(payload.prerequisites.map(|v| serde_json::json!(v)))
    .bind(payload.eligibility.as_deref())
    .bind(payload.certificate_available)
    .bind(payload.is_featured)
    .bind(payload.status.as_deref())
    .bind(payload.seo_title.as_deref())
    .bind(payload.seo_description.as_deref())
    .bind(payload.standard_price)
    .bind(payload.discount_amount)
    .bind(payload.discount_percentage)
    .bind(payload.registration_fee)
    .bind(payload.installment_options)
    .bind(payload.currency.as_deref())
    .bind(payload.tax_rate)
    .bind(payload.offer_title.as_deref())
    .bind(payload.offer_valid_until)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Course not found".to_string()))?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "course.update",
        "course",
        Some(course.id),
        serde_json::json!({"name": course.name, "status": course.status}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses"]).await;

    Ok(Json(ApiResponse::with_message(course, "Course updated")))
}

#[utoipa::path(
    patch,
    path = "/api/v1/admin/courses/{id}/publish",
    request_body = PublishCourseRequest,
    responses((status = 200, description = "Updated course publication status")),
    tag = "Admin Courses"
)]
pub async fn admin_publish_course(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<PublishCourseRequest>,
) -> AppResult<Json<ApiResponse<Course>>> {
    auth.require("courses.manage")?;
    if !matches!(payload.status.as_str(), "published" | "draft" | "archived") {
        return Err(AppError::BadRequest("Invalid course status".to_string()));
    }

    let course = sqlx::query_as::<_, Course>(
        r#"
        UPDATE courses
        SET status = $2,
            published_at = CASE WHEN $2 = 'published' AND published_at IS NULL THEN NOW() ELSE published_at END
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(&payload.status)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Course not found".to_string()))?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "course.publish_status",
        "course",
        Some(id),
        serde_json::json!({"status": course.status}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses"]).await;

    Ok(Json(ApiResponse::with_message(course, "Course status updated")))
}

pub async fn admin_duplicate_course(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<(StatusCode, Json<ApiResponse<Course>>)> {
    auth.require("courses.manage")?;

    let src = sqlx::query_as::<_, Course>(
        "SELECT * FROM courses WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Source course not found".to_string()))?;

    let suffix = &Uuid::new_v4().simple().to_string()[..6];
    let new_name = format!("{} (Copy)", src.name);
    let new_slug = format!("{}-copy-{}", src.slug, suffix);

    let mut tx = state.db.begin().await?;
    let duplicated = sqlx::query_as::<_, Course>(
        r#"
        INSERT INTO courses (
            category_id, name, slug, short_description, full_description,
            target_audience, level, duration_label, duration_hours, learning_mode,
            language, thumbnail_url, banner_url, learning_outcomes, prerequisites,
            eligibility, certificate_available, is_featured, status, seo_title, seo_description,
            standard_price, discount_amount, discount_percentage, registration_fee,
            installment_options, currency, tax_rate, offer_title, offer_valid_until, created_by
        )
        VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
            $16, $17, FALSE, 'draft', $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29
        )
        RETURNING *
        "#,
    )
    .bind(src.category_id)
    .bind(&new_name)
    .bind(&new_slug)
    .bind(&src.short_description)
    .bind(&src.full_description)
    .bind(&src.target_audience)
    .bind(&src.level)
    .bind(&src.duration_label)
    .bind(src.duration_hours)
    .bind(&src.learning_mode)
    .bind(&src.language)
    .bind(src.thumbnail_url.as_deref())
    .bind(src.banner_url.as_deref())
    .bind(&src.learning_outcomes)
    .bind(&src.prerequisites)
    .bind(src.eligibility.as_deref())
    .bind(src.certificate_available)
    .bind(src.seo_title.as_deref())
    .bind(src.seo_description.as_deref())
    .bind(src.standard_price)
    .bind(src.discount_amount)
    .bind(src.discount_percentage)
    .bind(src.registration_fee)
    .bind(&src.installment_options)
    .bind(&src.currency)
    .bind(src.tax_rate)
    .bind(src.offer_title.as_deref())
    .bind(src.offer_valid_until)
    .bind(auth.user_id)
    .fetch_one(&mut *tx)
    .await?;

    // Copy curriculum modules & lessons
    let modules = sqlx::query_as::<_, CurriculumModule>(
        "SELECT * FROM curriculum_modules WHERE course_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC",
    )
    .bind(src.id)
    .fetch_all(&mut *tx)
    .await?;

    for m in modules {
        let new_mod_id: Uuid = sqlx::query_scalar(
            r#"
            INSERT INTO curriculum_modules (course_id, title, description, sort_order, duration_minutes, learning_outcomes, is_published)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id
            "#,
        )
        .bind(duplicated.id)
        .bind(&m.title)
        .bind(m.description.as_deref())
        .bind(m.sort_order)
        .bind(m.duration_minutes)
        .bind(&m.learning_outcomes)
        .bind(m.is_published)
        .fetch_one(&mut *tx)
        .await?;

        let lessons = sqlx::query_as::<_, CurriculumLesson>(
            "SELECT * FROM curriculum_lessons WHERE module_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC",
        )
        .bind(m.id)
        .fetch_all(&mut *tx)
        .await?;

        for l in lessons {
            sqlx::query(
                r#"
                INSERT INTO curriculum_lessons (module_id, chapter_title, title, description, topics, learning_outcomes, duration_minutes, sort_order, supporting_document_url, supporting_document_name, is_published)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                "#,
            )
            .bind(new_mod_id)
            .bind(l.chapter_title.as_deref())
            .bind(&l.title)
            .bind(l.description.as_deref())
            .bind(&l.topics)
            .bind(&l.learning_outcomes)
            .bind(l.duration_minutes)
            .bind(l.sort_order)
            .bind(l.supporting_document_url.as_deref())
            .bind(l.supporting_document_name.as_deref())
            .bind(l.is_published)
            .execute(&mut *tx)
            .await?;
        }
    }

    tx.commit().await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "course.duplicate",
        "course",
        Some(duplicated.id),
        serde_json::json!({"source_course_id": id}),
    )
    .await;

    Ok((StatusCode::CREATED, Json(ApiResponse::with_message(duplicated, "Course duplicated as draft"))))
}

pub async fn admin_delete_course(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("courses.manage")?;

    let active_enrolments: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM enrolments WHERE course_id = $1 AND status = 'confirmed' AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_one(&state.db)
    .await?;

    if active_enrolments > 0 {
        return Err(AppError::Conflict(
            "Cannot delete a course with active enrolments; archive it instead".to_string(),
        ));
    }

    sqlx::query("UPDATE courses SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(&state.db)
        .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "course.delete",
        "course",
        Some(id),
        serde_json::json!({}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["courses"]).await;

    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}

pub async fn admin_list_categories(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<CourseCategory>>>> {
    auth.require("courses.view")?;
    let items = sqlx::query_as::<_, CourseCategory>(
        "SELECT * FROM course_categories WHERE deleted_at IS NULL ORDER BY sort_order ASC, name ASC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(items)))
}

pub async fn admin_create_category(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertCategoryRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<CourseCategory>>)> {
    auth.require("courses.manage")?;
    payload.validate()?;
    let slug_val = payload
        .slug
        .as_deref()
        .map(make_slug)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| make_slug(&payload.name));

    let cat = sqlx::query_as::<_, CourseCategory>(
        "INSERT INTO course_categories (name, slug, description, sort_order, is_active) VALUES ($1, $2, $3, $4, $5) RETURNING *",
    )
    .bind(payload.name.trim())
    .bind(&slug_val)
    .bind(payload.description.as_deref())
    .bind(payload.sort_order.unwrap_or(0))
    .bind(payload.is_active.unwrap_or(true))
    .fetch_one(&state.db)
    .await?;

    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok((StatusCode::CREATED, Json(ApiResponse::ok(cat))))
}

pub async fn admin_update_category(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpsertCategoryRequest>,
) -> AppResult<Json<ApiResponse<CourseCategory>>> {
    auth.require("courses.manage")?;
    payload.validate()?;
    let slug_val = payload
        .slug
        .as_deref()
        .map(make_slug)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| make_slug(&payload.name));

    let cat = sqlx::query_as::<_, CourseCategory>(
        r#"
        UPDATE course_categories
        SET name = $2, slug = $3, description = $4,
            sort_order = COALESCE($5, sort_order),
            is_active = COALESCE($6, is_active)
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.name.trim())
    .bind(&slug_val)
    .bind(payload.description.as_deref())
    .bind(payload.sort_order)
    .bind(payload.is_active)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Category not found".to_string()))?;

    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok(Json(ApiResponse::ok(cat)))
}

pub async fn admin_delete_category(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("courses.manage")?;
    sqlx::query("UPDATE course_categories SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(&state.db)
        .await?;
    trigger_frontend_revalidation(&state, &["courses"]).await;
    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}
