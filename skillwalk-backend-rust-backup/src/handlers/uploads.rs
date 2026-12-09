use axum::{
    body::Body,
    extract::{Multipart, Path, State},
    http::{header, StatusCode},
    response::Response,
    Json,
};
use std::path::PathBuf;
use tokio::fs;
use uuid::Uuid;

use crate::{
    auth::AuthenticatedAdmin,
    errors::{AppError, AppResult},
    middleware::record_audit_log,
    models::MediaFile,
    state::AppState,
    utils::ApiResponse,
};

fn detect_allowed_mime(bytes: &[u8], file_name: &str) -> Option<(&'static str, &'static str)> {
    let ext = file_name
        .rsplit('.')
        .next()
        .unwrap_or("")
        .to_lowercase();

    // Magic-byte validation to prevent disguised executable or script uploads
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) && ext == "png" {
        return Some(("image/png", "png"));
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) && (ext == "jpg" || ext == "jpeg") {
        return Some(("image/jpeg", "jpg"));
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" && ext == "webp" {
        return Some(("image/webp", "webp"));
    }
    if bytes.starts_with(b"%PDF-") && ext == "pdf" {
        return Some(("application/pdf", "pdf"));
    }
    // DOCX (ZIP PK header)
    if bytes.starts_with(&[0x50, 0x4B, 0x03, 0x04]) && ext == "docx" {
        return Some((
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "docx",
        ));
    }

    None
}

#[utoipa::path(
    post,
    path = "/api/v1/uploads",
    responses((status = 201, description = "Uploaded media or curriculum file")),
    tag = "Uploads"
)]
pub async fn upload_file(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
    mut multipart: Multipart,
) -> AppResult<(StatusCode, Json<ApiResponse<MediaFile>>)> {
    auth.require("uploads.manage")?;

    let mut folder = "general".to_string();
    let mut uploaded_bytes: Option<Vec<u8>> = None;
    let mut original_name = "upload".to_string();

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::BadRequest(format!("Invalid multipart payload: {e}")))?
    {
        let name = field.name().unwrap_or("").to_string();
        if name == "folder" {
            let txt = field.text().await.unwrap_or_else(|_| "general".to_string());
            let clean: String = txt
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                .collect();
            if !clean.is_empty() {
                folder = clean;
            }
        } else if name == "file" {
            original_name = field
                .file_name()
                .map(|s| s.to_string())
                .unwrap_or_else(|| "file".to_string());
            let data = field
                .bytes()
                .await
                .map_err(|e| AppError::BadRequest(format!("Failed reading uploaded file: {e}")))?;

            if data.is_empty() {
                return Err(AppError::BadRequest("Uploaded file cannot be empty".to_string()));
            }
            if data.len() > state.config.max_upload_bytes {
                return Err(AppError::BadRequest(format!(
                    "File exceeds maximum allowed size of {} bytes",
                    state.config.max_upload_bytes
                )));
            }
            uploaded_bytes = Some(data.to_vec());
        }
    }

    let bytes = uploaded_bytes
        .ok_or_else(|| AppError::BadRequest("Missing 'file' field in multipart upload".to_string()))?;

    let (mime_type, safe_ext) = detect_allowed_mime(&bytes, &original_name).ok_or_else(|| {
        AppError::BadRequest(
            "Unsupported or mismatched file type. Allowed: PNG, JPG, WebP, PDF, DOCX".to_string(),
        )
    })?;

    let id = Uuid::new_v4();
    let stored_name = format!("{id}.{safe_ext}");
    let dir_path = PathBuf::from(&state.config.upload_dir).join(&folder);
    fs::create_dir_all(&dir_path)
        .await
        .map_err(|e| AppError::Internal(format!("Upload directory error: {e}")))?;

    let full_path = dir_path.join(&stored_name);
    fs::write(&full_path, &bytes)
        .await
        .map_err(|e| AppError::Internal(format!("Failed saving file: {e}")))?;

    let file_url = format!("/api/v1/uploads/{id}/file");
    let media = sqlx::query_as::<_, MediaFile>(
        r#"
        INSERT INTO media_files (id, original_name, stored_name, mime_type, size_bytes, file_url, folder, uploaded_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(&original_name)
    .bind(format!("{folder}/{stored_name}"))
    .bind(mime_type)
    .bind(bytes.len() as i64)
    .bind(&file_url)
    .bind(&folder)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await?;

    record_audit_log(
        &state.db,
        Some(auth.user_id),
        Some(&auth.email),
        "uploads.create",
        "media_file",
        Some(media.id),
        serde_json::json!({"original_name": media.original_name, "mime_type": media.mime_type}),
    )
    .await;

    Ok((StatusCode::CREATED, Json(ApiResponse::ok(media))))
}

pub async fn serve_uploaded_file(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> AppResult<Response> {
    let media = sqlx::query_as::<_, MediaFile>(
        "SELECT * FROM media_files WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Uploaded file not found".to_string()))?;

    let file_path = PathBuf::from(&state.config.upload_dir).join(&media.stored_name);
    let data = fs::read(&file_path)
        .await
        .map_err(|_| AppError::NotFound("File missing from storage".to_string()))?;

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, media.mime_type)
        .header("X-Content-Type-Options", "nosniff")
        .header(
            header::CONTENT_DISPOSITION,
            format!("inline; filename=\"{}\"", media.original_name.replace('"', "")),
        )
        .body(Body::from(data))
        .map_err(|e| AppError::Internal(format!("Response build error: {e}")))
}

pub async fn list_media_files(
    State(state): State<AppState>,
    auth: AuthenticatedAdmin,
) -> AppResult<Json<ApiResponse<Vec<MediaFile>>>> {
    auth.require("uploads.manage")?;
    let files = sqlx::query_as::<_, MediaFile>(
        "SELECT * FROM media_files WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 100",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(ApiResponse::ok(files)))
}
