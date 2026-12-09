use chrono::{DateTime, NaiveDate, NaiveTime, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    models::{
        Batch, BatchSchedule, Course, CourseCategory, CurriculumLesson, CurriculumModule,
        Trainer,
    },
    services::pricing::PriceBreakdown,
};

// ============================================================================
// AUTH DTOs
// ============================================================================

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct LoginRequest {
    #[validate(email(message = "Please enter a valid email address"))]
    pub email: String,
    #[validate(length(min = 6, message = "Password must be at least 6 characters"))]
    pub password: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct AuthUserDto {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    pub role_code: String,
    pub role_name: String,
    pub permissions: Vec<String>,
    pub csrf_token: String,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct ChangePasswordRequest {
    #[validate(length(min = 6))]
    pub current_password: String,
    #[validate(length(min = 10, message = "New password must be at least 10 characters"))]
    pub new_password: String,
}

// ============================================================================
// COURSE & CATEGORY DTOs
// ============================================================================

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertCategoryRequest {
    #[validate(length(min = 2, max = 120))]
    pub name: String,
    pub slug: Option<String>,
    pub description: Option<String>,
    pub sort_order: Option<i32>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertCourseRequest {
    pub category_id: Option<Uuid>,
    #[validate(length(min = 3, max = 200))]
    pub name: String,
    pub slug: Option<String>,
    #[validate(length(min = 10, max = 500))]
    pub short_description: String,
    #[validate(length(min = 20))]
    pub full_description: String,
    pub target_audience: String,
    pub level: String,
    #[validate(length(min = 2, max = 80))]
    pub duration_label: String,
    pub duration_hours: i32,
    pub learning_mode: String,
    pub language: Option<String>,
    pub thumbnail_url: Option<String>,
    pub banner_url: Option<String>,
    pub learning_outcomes: Option<Vec<String>>,
    pub prerequisites: Option<Vec<String>>,
    pub eligibility: Option<String>,
    pub certificate_available: Option<bool>,
    pub is_featured: Option<bool>,
    pub status: Option<String>,
    pub seo_title: Option<String>,
    pub seo_description: Option<String>,
    pub standard_price: Decimal,
    pub discount_amount: Option<Decimal>,
    pub discount_percentage: Option<Decimal>,
    pub registration_fee: Option<Decimal>,
    pub installment_options: Option<Value>,
    pub currency: Option<String>,
    pub tax_rate: Option<Decimal>,
    pub offer_title: Option<String>,
    pub offer_valid_until: Option<DateTime<Utc>>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct PublishCourseRequest {
    pub status: String, // "published" | "draft" | "archived"
}

#[derive(Debug, Deserialize)]
pub struct CourseFilterParams {
    pub search: Option<String>,
    pub audience: Option<String>,
    pub category_id: Option<Uuid>,
    pub category_slug: Option<String>,
    pub learning_mode: Option<String>,
    pub level: Option<String>,
    pub status: Option<String>,
    pub featured: Option<bool>,
    pub sort: Option<String>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct PublicBatchSummary {
    pub batch: Batch,
    pub pricing: PriceBreakdown,
    pub trainers: Vec<Trainer>,
    pub schedules: Vec<BatchSchedule>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct PublicCurriculumModule {
    pub module: CurriculumModule,
    pub lessons: Vec<CurriculumLesson>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct PublicCourseListItem {
    pub course: Course,
    pub category: Option<CourseCategory>,
    pub pricing: PriceBreakdown,
    pub upcoming_batches: Vec<PublicBatchSummary>,
    pub total_available_seats: i64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct PublicCourseDetail {
    pub course: Course,
    pub category: Option<CourseCategory>,
    pub pricing: PriceBreakdown,
    pub batches: Vec<PublicBatchSummary>,
    pub curriculum: Vec<PublicCurriculumModule>,
    pub trainers: Vec<Trainer>,
}

// ============================================================================
// BATCH DTOs
// ============================================================================

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertBatchRequest {
    pub course_id: Uuid,
    #[validate(length(min = 2, max = 180))]
    pub name: String,
    #[validate(length(min = 2, max = 80))]
    pub batch_code: String,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub registration_open_date: Option<NaiveDate>,
    pub registration_close_date: Option<NaiveDate>,
    pub class_start_time: NaiveTime,
    pub class_end_time: NaiveTime,
    pub timezone: Option<String>,
    pub days_of_week: Vec<String>,
    #[validate(length(min = 2, max = 80))]
    pub duration_label: String,
    pub learning_mode: String,
    pub venue_details: Option<String>,
    pub meeting_url: Option<String>,
    #[validate(range(min = 1, max = 5000))]
    pub max_capacity: i32,
    pub status: Option<String>,
    pub registration_status: Option<String>,
    pub batch_fee: Option<Decimal>,
    pub discount_amount: Option<Decimal>,
    pub discount_percentage: Option<Decimal>,
    pub early_bird_price: Option<Decimal>,
    pub early_bird_valid_until: Option<DateTime<Utc>>,
    pub registration_fee: Option<Decimal>,
    pub installment_options: Option<Value>,
    pub currency: Option<String>,
    pub tax_rate: Option<Decimal>,
    pub offer_title: Option<String>,
    pub offer_valid_until: Option<DateTime<Utc>>,
    pub trainer_ids: Option<Vec<Uuid>>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateBatchStatusRequest {
    pub status: String,
    pub registration_status: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpsertBatchScheduleRequest {
    pub day_of_week: String,
    pub start_time: NaiveTime,
    pub end_time: NaiveTime,
    pub session_title: Option<String>,
    pub venue_or_link: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct AssignBatchTrainersRequest {
    pub assignments: Vec<TrainerAssignmentItem>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct TrainerAssignmentItem {
    pub trainer_id: Uuid,
    pub role: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchFilterParams {
    pub course_id: Option<Uuid>,
    pub status: Option<String>,
    pub search: Option<String>,
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct BatchDetailDto {
    pub batch: Batch,
    pub course_name: String,
    pub course_slug: String,
    pub confirmed_enrolments: i64,
    pub pricing: PriceBreakdown,
    pub trainers: Vec<Trainer>,
    pub schedules: Vec<BatchSchedule>,
}

// ============================================================================
// CURRICULUM DTOs
// ============================================================================

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertModuleRequest {
    pub course_id: Uuid,
    #[validate(length(min = 2, max = 200))]
    pub title: String,
    pub description: Option<String>,
    pub sort_order: Option<i32>,
    pub duration_minutes: Option<i32>,
    pub learning_outcomes: Option<Vec<String>>,
    pub is_published: Option<bool>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertLessonRequest {
    pub module_id: Uuid,
    pub chapter_title: Option<String>,
    #[validate(length(min = 2, max = 200))]
    pub title: String,
    pub description: Option<String>,
    pub topics: Option<Vec<String>>,
    pub learning_outcomes: Option<Vec<String>>,
    pub duration_minutes: Option<i32>,
    pub sort_order: Option<i32>,
    pub supporting_document_url: Option<String>,
    pub supporting_document_name: Option<String>,
    pub is_published: Option<bool>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ReorderItem {
    pub id: Uuid,
    pub sort_order: i32,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ReorderRequest {
    pub items: Vec<ReorderItem>,
}

// ============================================================================
// TRAINER DTOs
// ============================================================================

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertTrainerRequest {
    #[validate(length(min = 2, max = 160))]
    pub full_name: String,
    #[validate(email)]
    pub email: String,
    pub phone: Option<String>,
    #[validate(length(min = 3, max = 200))]
    pub headline: String,
    #[validate(length(min = 10))]
    pub bio: String,
    pub photo_url: Option<String>,
    pub expertise: Option<Vec<String>>,
    pub years_experience: i32,
    pub availability_status: Option<String>,
    pub availability_notes: Option<String>,
    pub linkedin_url: Option<String>,
    pub is_active: Option<bool>,
}

// ============================================================================
// STUDENT, ENROLMENT, PAYMENT & COUPON DTOs
// ============================================================================

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct PricePreviewRequest {
    pub course_id: Uuid,
    pub batch_id: Option<Uuid>,
    pub coupon_code: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct PublicEnrolmentRequest {
    #[validate(length(min = 2, max = 160))]
    pub full_name: String,
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 6, max = 40))]
    pub phone: String,
    pub audience_type: String,
    pub city: Option<String>,
    pub organization_or_college: Option<String>,
    pub batch_id: Uuid,
    pub coupon_code: Option<String>,
    pub payment_plan: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct AdminEnrolmentRequest {
    #[validate(length(min = 2, max = 160))]
    pub full_name: String,
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 6, max = 40))]
    pub phone: String,
    pub audience_type: String,
    pub city: Option<String>,
    pub organization_or_college: Option<String>,
    pub batch_id: Uuid,
    pub coupon_code: Option<String>,
    pub payment_plan: Option<String>,
    pub initial_payment_amount: Option<Decimal>,
    pub payment_method: Option<String>,
    pub transaction_reference: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertStudentRequest {
    #[validate(length(min = 2, max = 160))]
    pub full_name: String,
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 6, max = 40))]
    pub phone: String,
    pub audience_type: String,
    pub city: Option<String>,
    pub organization_or_college: Option<String>,
    pub status: Option<String>,
    pub internal_notes: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct RecordPaymentRequest {
    pub enrolment_id: Uuid,
    pub amount: Decimal,
    pub payment_method: String,
    pub transaction_reference: Option<String>,
    pub installment_number: Option<i32>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertCouponRequest {
    #[validate(length(min = 3, max = 64))]
    pub code: String,
    pub description: Option<String>,
    pub discount_type: String,
    pub discount_value: Decimal,
    pub max_discount_amount: Option<Decimal>,
    pub min_order_amount: Option<Decimal>,
    pub course_id: Option<Uuid>,
    pub batch_id: Option<Uuid>,
    pub max_uses: Option<i32>,
    pub valid_from: Option<DateTime<Utc>>,
    pub valid_until: Option<DateTime<Utc>>,
    pub is_active: Option<bool>,
}

// ============================================================================
// ENQUIRY DTOs
// ============================================================================

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateEnquiryRequest {
    #[validate(length(min = 2, max = 160))]
    pub student_name: String,
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 6, max = 40))]
    pub phone: String,
    pub audience_type: Option<String>,
    pub interested_course_id: Option<Uuid>,
    pub preferred_batch_id: Option<Uuid>,
    pub message: Option<String>,
    pub source: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateEnquiryRequest {
    pub lead_status: Option<String>,
    pub assigned_admin_id: Option<Uuid>,
    pub follow_up_date: Option<DateTime<Utc>>,
    pub interested_course_id: Option<Uuid>,
    pub preferred_batch_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct AddEnquiryNoteRequest {
    #[validate(length(min = 1, max = 2000))]
    pub note: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ConvertEnquiryRequest {
    pub batch_id: Option<Uuid>,
    pub city: Option<String>,
    pub organization_or_college: Option<String>,
}

// ============================================================================
// CMS, TESTIMONIAL & ADMIN USER DTOs
// ============================================================================

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertTestimonialRequest {
    #[validate(length(min = 2, max = 160))]
    pub author_name: String,
    #[validate(length(min = 2, max = 160))]
    pub author_role: String,
    pub author_organization: Option<String>,
    pub audience_type: Option<String>,
    pub course_id: Option<Uuid>,
    #[validate(length(min = 10, max = 1500))]
    pub quote: String,
    #[validate(range(min = 1, max = 5))]
    pub rating: i16,
    pub photo_url: Option<String>,
    pub is_featured: Option<bool>,
    pub is_published: Option<bool>,
    pub sort_order: Option<i32>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateCmsSectionRequest {
    pub title: Option<String>,
    pub subtitle: Option<String>,
    pub content: Value,
    pub sort_order: Option<i32>,
    pub is_visible: Option<bool>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateAdminUserRequest {
    pub role_id: Uuid,
    #[validate(length(min = 2, max = 160))]
    pub full_name: String,
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 10))]
    pub password: String,
    pub phone: Option<String>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateAdminUserRequest {
    pub role_id: Option<Uuid>,
    pub full_name: Option<String>,
    pub phone: Option<String>,
    pub is_active: Option<bool>,
    pub new_password: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateRolePermissionsRequest {
    pub permission_ids: Vec<Uuid>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateSettingRequest {
    pub setting_value: Value,
    pub description: Option<String>,
}
