use chrono::{DateTime, NaiveDate, NaiveTime, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::FromRow;
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Role {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    pub description: Option<String>,
    pub is_system: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Permission {
    pub id: Uuid,
    pub code: String,
    pub module: String,
    pub name: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct AdminUserSummary {
    pub id: Uuid,
    pub role_id: Uuid,
    pub role_code: String,
    pub role_name: String,
    pub full_name: String,
    pub email: String,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub is_active: bool,
    pub last_login_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct CourseCategory {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub sort_order: i32,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Course {
    pub id: Uuid,
    pub category_id: Option<Uuid>,
    pub name: String,
    pub slug: String,
    pub short_description: String,
    pub full_description: String,
    pub target_audience: String,
    pub level: String,
    pub duration_label: String,
    pub duration_hours: i32,
    pub learning_mode: String,
    pub language: String,
    pub thumbnail_url: Option<String>,
    pub banner_url: Option<String>,
    pub learning_outcomes: Value,
    pub prerequisites: Value,
    pub eligibility: Option<String>,
    pub certificate_available: bool,
    pub is_featured: bool,
    pub status: String,
    pub seo_title: Option<String>,
    pub seo_description: Option<String>,
    pub standard_price: Decimal,
    pub discount_amount: Decimal,
    pub discount_percentage: Decimal,
    pub registration_fee: Decimal,
    pub installment_options: Value,
    pub currency: String,
    pub tax_rate: Decimal,
    pub offer_title: Option<String>,
    pub offer_valid_until: Option<DateTime<Utc>>,
    pub published_at: Option<DateTime<Utc>>,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Batch {
    pub id: Uuid,
    pub course_id: Uuid,
    pub name: String,
    pub batch_code: String,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub registration_open_date: Option<NaiveDate>,
    pub registration_close_date: Option<NaiveDate>,
    pub class_start_time: NaiveTime,
    pub class_end_time: NaiveTime,
    pub timezone: String,
    pub days_of_week: Value,
    pub duration_label: String,
    pub learning_mode: String,
    pub venue_details: Option<String>,
    pub meeting_url: Option<String>,
    pub max_capacity: i32,
    pub available_seats: i32,
    pub status: String,
    pub registration_status: String,
    pub batch_fee: Option<Decimal>,
    pub discount_amount: Decimal,
    pub discount_percentage: Decimal,
    pub early_bird_price: Option<Decimal>,
    pub early_bird_valid_until: Option<DateTime<Utc>>,
    pub registration_fee: Option<Decimal>,
    pub installment_options: Option<Value>,
    pub currency: Option<String>,
    pub tax_rate: Option<Decimal>,
    pub offer_title: Option<String>,
    pub offer_valid_until: Option<DateTime<Utc>>,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct BatchSchedule {
    pub id: Uuid,
    pub batch_id: Uuid,
    pub day_of_week: String,
    pub start_time: NaiveTime,
    pub end_time: NaiveTime,
    pub session_title: Option<String>,
    pub venue_or_link: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct CurriculumModule {
    pub id: Uuid,
    pub course_id: Uuid,
    pub title: String,
    pub description: Option<String>,
    pub sort_order: i32,
    pub duration_minutes: i32,
    pub learning_outcomes: Value,
    pub is_published: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct CurriculumLesson {
    pub id: Uuid,
    pub module_id: Uuid,
    pub chapter_title: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub topics: Value,
    pub learning_outcomes: Value,
    pub duration_minutes: i32,
    pub sort_order: i32,
    pub supporting_document_url: Option<String>,
    pub supporting_document_name: Option<String>,
    pub is_published: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Trainer {
    pub id: Uuid,
    pub admin_user_id: Option<Uuid>,
    pub full_name: String,
    pub email: String,
    pub phone: Option<String>,
    pub headline: String,
    pub bio: String,
    pub photo_url: Option<String>,
    pub expertise: Value,
    pub years_experience: i32,
    pub availability_status: String,
    pub availability_notes: Option<String>,
    pub linkedin_url: Option<String>,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Student {
    pub id: Uuid,
    pub student_code: String,
    pub full_name: String,
    pub email: String,
    pub phone: String,
    pub audience_type: String,
    pub city: Option<String>,
    pub organization_or_college: Option<String>,
    pub status: String,
    pub internal_notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Coupon {
    pub id: Uuid,
    pub code: String,
    pub description: Option<String>,
    pub discount_type: String,
    pub discount_value: Decimal,
    pub max_discount_amount: Option<Decimal>,
    pub min_order_amount: Decimal,
    pub course_id: Option<Uuid>,
    pub batch_id: Option<Uuid>,
    pub max_uses: Option<i32>,
    pub used_count: i32,
    pub valid_from: DateTime<Utc>,
    pub valid_until: Option<DateTime<Utc>>,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Enrolment {
    pub id: Uuid,
    pub enrolment_number: String,
    pub student_id: Uuid,
    pub course_id: Uuid,
    pub batch_id: Uuid,
    pub coupon_id: Option<Uuid>,
    pub base_amount: Decimal,
    pub discount_amount: Decimal,
    pub coupon_discount_amount: Decimal,
    pub tax_amount: Decimal,
    pub registration_fee: Decimal,
    pub total_payable: Decimal,
    pub amount_paid: Decimal,
    pub currency: String,
    pub payment_plan: String,
    pub payment_status: String,
    pub status: String,
    pub enrolled_at: DateTime<Utc>,
    pub confirmed_at: Option<DateTime<Utc>>,
    pub cancelled_at: Option<DateTime<Utc>>,
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Payment {
    pub id: Uuid,
    pub enrolment_id: Uuid,
    pub student_id: Uuid,
    pub amount: Decimal,
    pub currency: String,
    pub payment_method: String,
    pub transaction_reference: Option<String>,
    pub installment_number: i32,
    pub status: String,
    pub paid_at: DateTime<Utc>,
    pub recorded_by: Option<Uuid>,
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Enquiry {
    pub id: Uuid,
    pub student_name: String,
    pub email: String,
    pub phone: String,
    pub audience_type: String,
    pub interested_course_id: Option<Uuid>,
    pub preferred_batch_id: Option<Uuid>,
    pub message: Option<String>,
    pub source: String,
    pub assigned_admin_id: Option<Uuid>,
    pub follow_up_date: Option<DateTime<Utc>>,
    pub lead_status: String,
    pub converted_student_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct EnquiryNote {
    pub id: Uuid,
    pub enquiry_id: Uuid,
    pub admin_user_id: Option<Uuid>,
    pub note: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct Testimonial {
    pub id: Uuid,
    pub author_name: String,
    pub author_role: String,
    pub author_organization: Option<String>,
    pub audience_type: String,
    pub course_id: Option<Uuid>,
    pub quote: String,
    pub rating: i16,
    pub photo_url: Option<String>,
    pub is_featured: bool,
    pub is_published: bool,
    pub sort_order: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct CmsPage {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub seo_title: Option<String>,
    pub seo_description: Option<String>,
    pub is_published: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct CmsSection {
    pub id: Uuid,
    pub page_id: Uuid,
    pub section_key: String,
    pub title: Option<String>,
    pub subtitle: Option<String>,
    pub content: Value,
    pub sort_order: i32,
    pub is_visible: bool,
    pub updated_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct MediaFile {
    pub id: Uuid,
    pub original_name: String,
    pub stored_name: String,
    pub mime_type: String,
    pub size_bytes: i64,
    pub file_url: String,
    pub folder: String,
    pub uploaded_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct AuditLog {
    pub id: Uuid,
    pub actor_id: Option<Uuid>,
    pub actor_email: Option<String>,
    pub action: String,
    pub entity_type: String,
    pub entity_id: Option<Uuid>,
    pub details: Value,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct ApplicationSetting {
    pub id: Uuid,
    pub setting_key: String,
    pub setting_value: Value,
    pub category: String,
    pub description: Option<String>,
    pub updated_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}
