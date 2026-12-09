use rust_decimal::Decimal;
use utoipa::OpenApi;

use skillwalk_backend::{
    auth::{hash_password, verify_password},
    routes::ApiDoc,
    utils::{generate_pdf_bytes, generate_xlsx_bytes, make_slug},
};

#[test]
fn openapi_spec_contains_v1_paths() {
    let doc = ApiDoc::openapi();
    let json = serde_json::to_string(&doc).expect("OpenAPI serializes");
    assert!(json.contains("/api/v1/auth/login"));
    assert!(json.contains("/api/v1/courses"));
    assert!(json.contains("/api/v1/enrolments"));
    assert!(json.contains("/api/v1/enquiries"));
    assert!(json.contains("/api/v1/pricing/preview"));
}

#[test]
fn argon2_password_hash_and_verify_roundtrip() {
    let pw = "SkillwalkStrongPass!2026";
    let hashed = hash_password(pw).expect("hashing succeeds");
    assert_ne!(hashed, pw);
    assert!(verify_password(pw, &hashed));
    assert!(!verify_password("WrongPassword", &hashed));
}

#[test]
fn report_exporters_produce_valid_signatures() {
    let headers = ["Course", "Enrolments", "Revenue"];
    let rows = vec![vec![
        "Applied AI Engineering".to_string(),
        "24".to_string(),
        Decimal::from(480000).to_string(),
    ]];

    let pdf = generate_pdf_bytes("Course Performance", &headers, &rows);
    assert!(pdf.starts_with(b"%PDF-1.4"));

    let xlsx = generate_xlsx_bytes("Report", &headers, &rows).expect("xlsx builds");
    assert!(xlsx.starts_with(b"PK"));
}

#[test]
fn slug_helper_normalizes_titles() {
    assert_eq!(
        make_slug("Full Stack Engineering & Cloud!"),
        "full-stack-engineering-cloud"
    );
}
