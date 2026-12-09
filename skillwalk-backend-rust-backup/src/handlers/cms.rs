use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    auth::AuthenticatedAdmin,
    dto::{UpdateCmsSectionRequest, UpsertTestimonialRequest},
    errors::{AppError, AppResult},
    middleware::{record_audit_log, trigger_frontend_revalidation},
    models::{CmsPage, CmsSection, Testimonial},
    state::AppState,
    utils::ApiResponse,
};

#[derive(Debug, Serialize, ToSchema)]
pub struct CmsPageWithSections {
    pub page: CmsPage,
    pub sections: Vec<CmsSection>,
}

pub async fn get_public_cms_page(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> AppResult<Json<ApiResponse<CmsPageWithSections>>> {
    let page = sqlx::query_as::<_, CmsPage>(
        "SELECT * FROM cms_pages WHERE LOWER(slug) = LOWER($1) AND is_published = TRUE",
    )
    .bind(&slug)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("CMS page not found".to_string()))?;

    let sections = sqlx::query_as::<_, CmsSection>(
        "SELECT * FROM cms_sections WHERE page_id = $1 AND is_visible = TRUE ORDER BY sort_order ASC, created_at ASC",
    )
    .bind(page.id)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(ApiResponse::ok(CmsPageWithSections { page, sections })))
}

pub async fn list_public_testimonials(
    State(state): State<AppState>,
) -> AppResult<Json<ApiResponse<Vec<Testimonial>>>> {
    let items = sqlx::query_as::<_, Testimonial>(
        "SELECT * FROM testimonials WHERE is_published = TRUE AND deleted_at IS NULL ORDER BY is_featured DESC, sort_order ASC, created_at DESC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(items)))
}

pub async fn admin_list_cms_pages(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<CmsPageWithSections>>>> {
    auth.require("cms.view")?;
    let pages = sqlx::query_as::<_, CmsPage>("SELECT * FROM cms_pages ORDER BY slug ASC")
        .fetch_all(&state.db)
        .await?;

    let mut result = Vec::with_capacity(pages.len());
    for page in pages {
        let sections = sqlx::query_as::<_, CmsSection>(
            "SELECT * FROM cms_sections WHERE page_id = $1 ORDER BY sort_order ASC, created_at ASC",
        )
        .bind(page.id)
        .fetch_all(&state.db)
        .await?;
        result.push(CmsPageWithSections { page, sections });
    }

    Ok(Json(ApiResponse::ok(result)))
}

pub async fn admin_update_cms_section(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateCmsSectionRequest>,
) -> AppResult<Json<ApiResponse<CmsSection>>> {
    auth.require("cms.manage")?;

    let section = sqlx::query_as::<_, CmsSection>(
        r#"
        UPDATE cms_sections SET
            title = $2,
            subtitle = $3,
            content = $4,
            sort_order = COALESCE($5, sort_order),
            is_visible = COALESCE($6, is_visible),
            updated_by = $7
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.title.as_deref())
    .bind(payload.subtitle.as_deref())
    .bind(payload.content)
    .bind(payload.sort_order)
    .bind(payload.is_visible)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("CMS section not found".to_string()))?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "cms.section.update",
        "cms_section",
        Some(id),
        serde_json::json!({"section_key": section.section_key}),
    )
    .await;
    trigger_frontend_revalidation(&state, &["cms"]).await;

    Ok(Json(ApiResponse::with_message(section, "CMS section updated")))
}

pub async fn admin_list_testimonials(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<Testimonial>>>> {
    auth.require("cms.view")?;
    let items = sqlx::query_as::<_, Testimonial>(
        "SELECT * FROM testimonials WHERE deleted_at IS NULL ORDER BY sort_order ASC, created_at DESC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(items)))
}

pub async fn admin_create_testimonial(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Json(payload): Json<UpsertTestimonialRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<Testimonial>>)> {
    auth.require("cms.manage")?;
    payload.validate()?;

    let item = sqlx::query_as::<_, Testimonial>(
        r#"
        INSERT INTO testimonials (
            author_name, author_role, author_organization, audience_type, course_id,
            quote, rating, photo_url, is_featured, is_published, sort_order
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *
        "#,
    )
    .bind(payload.author_name.trim())
    .bind(payload.author_role.trim())
    .bind(payload.author_organization.as_deref())
    .bind(payload.audience_type.as_deref().unwrap_or("students"))
    .bind(payload.course_id)
    .bind(payload.quote.trim())
    .bind(payload.rating)
    .bind(payload.photo_url.as_deref())
    .bind(payload.is_featured.unwrap_or(false))
    .bind(payload.is_published.unwrap_or(true))
    .bind(payload.sort_order.unwrap_or(0))
    .fetch_one(&state.db)
    .await?;

    trigger_frontend_revalidation(&state, &["testimonials", "cms"]).await;
    Ok((StatusCode::CREATED, Json(ApiResponse::ok(item))))
}

pub async fn admin_update_testimonial(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpsertTestimonialRequest>,
) -> AppResult<Json<ApiResponse<Testimonial>>> {
    auth.require("cms.manage")?;
    payload.validate()?;

    let item = sqlx::query_as::<_, Testimonial>(
        r#"
        UPDATE testimonials SET
            author_name = $2, author_role = $3, author_organization = $4,
            audience_type = COALESCE($5, audience_type),
            course_id = $6, quote = $7, rating = $8, photo_url = $9,
            is_featured = COALESCE($10, is_featured),
            is_published = COALESCE($11, is_published),
            sort_order = COALESCE($12, sort_order)
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(payload.author_name.trim())
    .bind(payload.author_role.trim())
    .bind(payload.author_organization.as_deref())
    .bind(payload.audience_type.as_deref())
    .bind(payload.course_id)
    .bind(payload.quote.trim())
    .bind(payload.rating)
    .bind(payload.photo_url.as_deref())
    .bind(payload.is_featured)
    .bind(payload.is_published)
    .bind(payload.sort_order)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Testimonial not found".to_string()))?;

    trigger_frontend_revalidation(&state, &["testimonials", "cms"]).await;
    Ok(Json(ApiResponse::ok(item)))
}

pub async fn admin_delete_testimonial(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    auth.require("cms.manage")?;
    sqlx::query("UPDATE testimonials SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL")
        .bind(id)
        .execute(&state.db)
        .await?;
    trigger_frontend_revalidation(&state, &["testimonials", "cms"]).await;
    Ok(Json(ApiResponse::ok(serde_json::json!({"deleted": true}))))
}
