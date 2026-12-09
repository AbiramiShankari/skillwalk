use axum::{
    http::{header, HeaderValue, Method},
    middleware,
    response::Html,
    routing::{delete, get, patch, post, put},
    Json, Router,
};
use tower_http::{
    cors::CorsLayer,
    limit::RequestBodyLimitLayer,
    trace::TraceLayer,
};
use utoipa::OpenApi;

use crate::{
    dto,
    errors::ErrorBody,
    handlers::{
        admin, auth, batches, cms, courses, curriculum, enquiries, reports, students, trainers,
        uploads,
    },
    middleware::rate_limit_sensitive,
    models,
    services::pricing::PriceBreakdown,
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    info(
        title = "Skillwalk Platform REST API",
        version = "1.0.0",
        description = "Independently deployable Rust REST API powering the Skillwalk public EdTech website and secure administrative portal."
    ),
    paths(
        auth::login,
        auth::refresh_session,
        auth::logout,
        auth::me,
        courses::list_public_categories,
        courses::list_public_courses,
        courses::get_public_course,
        courses::admin_create_course,
        courses::admin_update_course,
        courses::admin_publish_course,
        batches::list_public_course_batches,
        batches::admin_create_batch,
        batches::admin_update_batch,
        students::preview_pricing,
        students::create_public_enrolment,
        enquiries::create_public_enquiry,
        uploads::upload_file
    ),
    components(schemas(
        ErrorBody,
        dto::LoginRequest,
        dto::AuthUserDto,
        dto::UpsertCourseRequest,
        dto::PublishCourseRequest,
        dto::UpsertBatchRequest,
        dto::PricePreviewRequest,
        dto::PublicEnrolmentRequest,
        dto::CreateEnquiryRequest,
        models::Course,
        models::CourseCategory,
        models::Batch,
        models::Trainer,
        models::Enquiry,
        models::MediaFile,
        PriceBreakdown
    )),
    tags(
        (name = "Auth", description = "Authentication and session lifecycle"),
        (name = "Public Courses", description = "Public course catalog and detail views"),
        (name = "Public Batches", description = "Public upcoming batch schedules"),
        (name = "Public Pricing", description = "Backend-authoritative pricing & coupon evaluation"),
        (name = "Public Enrolments", description = "Transactional student enrolment"),
        (name = "Public Enquiries", description = "Lead capture from public forms"),
        (name = "Admin Courses", description = "Administrative course management"),
        (name = "Admin Batches", description = "Administrative batch & capacity management"),
        (name = "Uploads", description = "Secure media and curriculum document uploads")
    )
)]
pub struct ApiDoc;

pub fn build_router(state: AppState) -> Router {
    let origins: Vec<HeaderValue> = state
        .config
        .allowed_origins
        .iter()
        .filter_map(|o| o.parse::<HeaderValue>().ok())
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(origins)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::CONTENT_TYPE,
            header::AUTHORIZATION,
            header::ACCEPT,
            header::HeaderName::from_static("x-csrf-token"),
        ])
        .allow_credentials(true);

    // Rate-limited public & auth mutation endpoints
    let sensitive_routes = Router::new()
        .route("/auth/login", post(auth::login))
        .route("/enquiries", post(enquiries::create_public_enquiry))
        .route("/enrolments", post(students::create_public_enrolment))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            rate_limit_sensitive,
        ));

    let v1_routes = Router::new()
        .merge(sensitive_routes)
        // Auth
        .route("/auth/refresh", post(auth::refresh_session))
        .route("/auth/logout", post(auth::logout))
        .route("/auth/me", get(auth::me))
        .route("/auth/change-password", post(auth::change_password))
        // Public Catalog & Site Content
        .route("/categories", get(courses::list_public_categories))
        .route("/courses", get(courses::list_public_courses))
        .route("/courses/:id_or_slug", get(courses::get_public_course))
        .route("/courses/:id/batches", get(batches::list_public_course_batches))
        .route("/courses/:id/curriculum", get(curriculum::get_public_course_curriculum))
        .route("/trainers", get(trainers::list_public_trainers))
        .route("/testimonials", get(cms::list_public_testimonials))
        .route("/cms/pages/:slug", get(cms::get_public_cms_page))
        .route("/pricing/preview", post(students::preview_pricing))
        // Uploads
        .route("/uploads", post(uploads::upload_file).get(uploads::list_media_files))
        .route("/uploads/:id/file", get(uploads::serve_uploaded_file))
        // Admin Courses & Categories
        .route(
            "/admin/courses",
            get(courses::admin_list_courses).post(courses::admin_create_course),
        )
        .route(
            "/admin/courses/:id",
            get(courses::admin_get_course)
                .put(courses::admin_update_course)
                .delete(courses::admin_delete_course),
        )
        .route("/admin/courses/:id/publish", patch(courses::admin_publish_course))
        .route("/admin/courses/:id/duplicate", post(courses::admin_duplicate_course))
        .route(
            "/admin/categories",
            get(courses::admin_list_categories).post(courses::admin_create_category),
        )
        .route(
            "/admin/categories/:id",
            put(courses::admin_update_category).delete(courses::admin_delete_category),
        )
        // Admin Batches
        .route(
            "/admin/batches",
            get(batches::admin_list_batches).post(batches::admin_create_batch),
        )
        .route(
            "/admin/batches/:id",
            get(batches::admin_get_batch)
                .put(batches::admin_update_batch)
                .delete(batches::admin_delete_batch),
        )
        .route("/admin/batches/:id/status", patch(batches::admin_update_batch_status))
        .route("/admin/batches/:id/schedules", post(batches::admin_add_batch_schedule))
        .route(
            "/admin/batches/:batch_id/schedules/:schedule_id",
            delete(batches::admin_delete_batch_schedule),
        )
        .route("/admin/batches/:id/trainers", put(batches::admin_assign_batch_trainers))
        // Admin Curriculum
        .route("/admin/curriculum/courses/:course_id", get(curriculum::admin_get_course_curriculum))
        .route("/admin/curriculum/modules", post(curriculum::admin_create_module))
        .route(
            "/admin/curriculum/modules/:id",
            put(curriculum::admin_update_module).delete(curriculum::admin_delete_module),
        )
        .route("/admin/curriculum/modules/reorder", patch(curriculum::admin_reorder_modules))
        .route("/admin/curriculum/lessons", post(curriculum::admin_create_lesson))
        .route(
            "/admin/curriculum/lessons/:id",
            put(curriculum::admin_update_lesson).delete(curriculum::admin_delete_lesson),
        )
        .route("/admin/curriculum/lessons/reorder", patch(curriculum::admin_reorder_lessons))
        // Admin Trainers
        .route(
            "/admin/trainers",
            get(trainers::admin_list_trainers).post(trainers::admin_create_trainer),
        )
        .route(
            "/admin/trainers/:id",
            put(trainers::admin_update_trainer).delete(trainers::admin_delete_trainer),
        )
        // Admin Students, Enrolments, Payments & Coupons
        .route(
            "/admin/students",
            get(students::admin_list_students).post(students::admin_create_student),
        )
        .route(
            "/admin/students/:id",
            get(students::admin_get_student).put(students::admin_update_student),
        )
        .route(
            "/admin/enrolments",
            get(students::admin_list_enrolments).post(students::admin_create_enrolment),
        )
        .route("/admin/enrolments/:id/cancel", patch(students::admin_cancel_enrolment))
        .route("/admin/payments", post(students::admin_record_payment))
        .route(
            "/admin/coupons",
            get(students::admin_list_coupons).post(students::admin_create_coupon),
        )
        .route("/admin/coupons/:id/toggle", patch(students::admin_toggle_coupon))
        .route("/admin/coupons/:id", delete(students::admin_delete_coupon))
        // Admin Enquiries
        .route("/admin/enquiries", get(enquiries::admin_list_enquiries))
        .route("/admin/enquiries/:id", patch(enquiries::admin_update_enquiry))
        .route("/admin/enquiries/:id/notes", post(enquiries::admin_add_enquiry_note))
        .route("/admin/enquiries/:id/convert", post(enquiries::admin_convert_enquiry_to_student))
        // Admin CMS & Testimonials
        .route("/admin/cms/pages", get(cms::admin_list_cms_pages))
        .route("/admin/cms/sections/:id", put(cms::admin_update_cms_section))
        .route(
            "/admin/testimonials",
            get(cms::admin_list_testimonials).post(cms::admin_create_testimonial),
        )
        .route(
            "/admin/testimonials/:id",
            put(cms::admin_update_testimonial).delete(cms::admin_delete_testimonial),
        )
        // Admin Dashboard & Reports
        .route("/admin/dashboard", get(reports::get_dashboard_overview))
        .route("/admin/reports/:report_type", get(reports::get_report))
        .route("/admin/reports/:report_type/export", get(reports::export_report))
        // Admin RBAC, Users, Settings, Audit & Backup
        .route(
            "/admin/users",
            get(admin::admin_list_users).post(admin::admin_create_user),
        )
        .route("/admin/users/:id", put(admin::admin_update_user))
        .route("/admin/roles", get(admin::admin_list_roles))
        .route("/admin/roles/:id/permissions", put(admin::admin_update_role_permissions))
        .route("/admin/permissions", get(admin::admin_list_permissions))
        .route("/admin/settings", get(admin::admin_list_settings))
        .route("/admin/settings/:key", put(admin::admin_update_setting))
        .route("/admin/audit-logs", get(admin::admin_list_audit_logs))
        .route("/admin/backup/verify", post(admin::admin_record_backup_verification));

    let openapi = ApiDoc::openapi();

    Router::new()
        .route("/health", get(health_check))
        .route("/api/v1/openapi.json", get({
            let spec = openapi.clone();
            move || async move { Json(spec) }
        }))
        .route("/api/v1/docs", get(swagger_docs_html))
        .nest("/api/v1", v1_routes)
        .layer(RequestBodyLimitLayer::new(state.config.max_upload_bytes + 1024 * 1024))
        .layer(TraceLayer::new_for_http())
        .layer(cors)
        .with_state(state)
}

async fn swagger_docs_html() -> Html<&'static str> {
    Html(
        r#"<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Skillwalk API Documentation</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({ url: '/api/v1/openapi.json', dom_id: '#swagger-ui' });
    };
  </script>
</body>
</html>"#,
    )
}

async fn health_check() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "status": "ok",
        "service": "skillwalk-backend",
        "version": env!("CARGO_PKG_VERSION")
    }))
}
