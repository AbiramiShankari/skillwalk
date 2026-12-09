export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    fields?: Record<string, string[]>;
  };
}

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface PaginatedData<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role_code: "super_admin" | "admin" | "course_manager" | "admission_manager" | "trainer" | string;
  role_name: string;
  permissions: string[];
  csrf_token: string;
}

export interface CourseCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InstallmentOption {
  label: string;
  installments: number;
  note?: string;
}

export type OfferingType = "workshop" | "course" | "cohort" | "webinar";

export interface Course {
  id: string;
  category_id?: string | null;
  offering_type: OfferingType;
  name: string;
  slug: string;
  short_description: string;
  full_description: string;
  target_audience: "students" | "graduates" | "professionals" | "all";
  level: "beginner" | "intermediate" | "advanced" | "all_levels";
  duration_label: string;
  duration_hours: number;
  learning_mode: "online" | "offline" | "hybrid";
  language: string;
  thumbnail_url?: string | null;
  banner_url?: string | null;
  learning_outcomes: string[];
  prerequisites: string[];
  eligibility?: string | null;
  certificate_available: boolean;
  is_featured: boolean;
  status: "draft" | "published" | "archived";
  seo_title?: string | null;
  seo_description?: string | null;
  standard_price: string;
  discount_amount: string;
  discount_percentage: string;
  registration_fee: string;
  installment_options: InstallmentOption[];
  currency: string;
  tax_rate: string;
  offer_title?: string | null;
  offer_valid_until?: string | null;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PriceBreakdown {
  original_price: string;
  discounted_price: string;
  course_or_batch_discount: string;
  coupon_discount: string;
  registration_fee: string;
  tax_rate: string;
  tax_amount: string;
  final_payable: string;
  currency: string;
  early_bird_applied: boolean;
  offer_label?: string | null;
  coupon_code?: string | null;
  coupon_id?: string | null;
  installment_options: InstallmentOption[];
}

export interface Batch {
  id: string;
  course_id: string;
  name: string;
  batch_code: string;
  start_date: string;
  end_date: string;
  registration_open_date?: string | null;
  registration_close_date?: string | null;
  class_start_time: string;
  class_end_time: string;
  timezone: string;
  days_of_week: string[];
  duration_label: string;
  learning_mode: "online" | "offline" | "hybrid";
  venue_details?: string | null;
  meeting_url?: string | null;
  max_capacity: number;
  available_seats: number;
  status:
    | "draft"
    | "upcoming"
    | "registration_open"
    | "filling_fast"
    | "full"
    | "ongoing"
    | "completed"
    | "cancelled";
  registration_status: "not_opened" | "open" | "closing_soon" | "closed";
  batch_fee?: string | null;
  discount_amount: string;
  discount_percentage: string;
  early_bird_price?: string | null;
  early_bird_valid_until?: string | null;
  registration_fee?: string | null;
  installment_options?: InstallmentOption[] | null;
  currency?: string | null;
  tax_rate?: string | null;
  offer_title?: string | null;
  offer_valid_until?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BatchSchedule {
  id: string;
  batch_id: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  session_title?: string | null;
  venue_or_link?: string | null;
}

export interface Trainer {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  headline: string;
  bio: string;
  photo_url?: string | null;
  expertise: string[];
  years_experience: number;
  availability_status: "available" | "partially_available" | "unavailable";
  availability_notes?: string | null;
  linkedin_url?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TrainerDetail {
  trainer: Trainer;
  assigned_batches: Array<{
    batch_id: string;
    batch_name: string;
    batch_code: string;
    course_name: string;
    role: string;
    status: string;
    start_date: string;
  }>;
}

export interface PublicBatchSummary {
  batch: Batch;
  pricing: PriceBreakdown;
  trainers: Trainer[];
  schedules: BatchSchedule[];
}

export interface BatchDetail extends PublicBatchSummary {
  course_name: string;
  course_slug: string;
  confirmed_enrolments: number;
}

export interface CurriculumLesson {
  id: string;
  module_id: string;
  chapter_title?: string | null;
  title: string;
  description?: string | null;
  topics: string[];
  learning_outcomes: string[];
  duration_minutes: number;
  sort_order: number;
  supporting_document_url?: string | null;
  supporting_document_name?: string | null;
  is_published: boolean;
}

export interface CurriculumModule {
  id: string;
  course_id: string;
  title: string;
  description?: string | null;
  sort_order: number;
  duration_minutes: number;
  learning_outcomes: string[];
  is_published: boolean;
}

export interface PublicCurriculumModule {
  module: CurriculumModule;
  lessons: CurriculumLesson[];
}

export interface PublicCourseListItem {
  course: Course;
  category?: CourseCategory | null;
  pricing: PriceBreakdown;
  upcoming_batches: PublicBatchSummary[];
  total_available_seats: number;
}

export interface PublicCourseDetail {
  course: Course;
  category?: CourseCategory | null;
  pricing: PriceBreakdown;
  batches: PublicBatchSummary[];
  curriculum: PublicCurriculumModule[];
  trainers: Trainer[];
}

export interface Student {
  id: string;
  student_code: string;
  full_name: string;
  email: string;
  phone: string;
  audience_type: "students" | "graduates" | "professionals";
  city?: string | null;
  organization_or_college?: string | null;
  status: "active" | "inactive" | "graduated" | "suspended";
  internal_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Enrolment {
  id: string;
  enrolment_number: string;
  student_id: string;
  course_id: string;
  batch_id: string;
  coupon_id?: string | null;
  base_amount: string;
  discount_amount: string;
  coupon_discount_amount: string;
  tax_amount: string;
  registration_fee: string;
  total_payable: string;
  amount_paid: string;
  currency: string;
  payment_plan: "full" | "installment";
  payment_status: "pending" | "partial" | "paid" | "refunded" | "failed";
  status: "pending" | "confirmed" | "waitlisted" | "cancelled" | "completed";
  enrolled_at: string;
  notes?: string | null;
}

export interface EnrolmentSummary {
  enrolment: Enrolment;
  student: Student;
  course_name: string;
  batch_name: string;
  batch_code: string;
}

export interface Payment {
  id: string;
  enrolment_id: string;
  student_id: string;
  amount: string;
  currency: string;
  payment_method: string;
  transaction_reference?: string | null;
  installment_number: number;
  status: string;
  paid_at: string;
  notes?: string | null;
}

export interface StudentDetail {
  student: Student;
  enrolments: EnrolmentSummary[];
  payments: Payment[];
}

export interface Coupon {
  id: string;
  code: string;
  description?: string | null;
  discount_type: "percentage" | "fixed";
  discount_value: string;
  max_discount_amount?: string | null;
  min_order_amount: string;
  course_id?: string | null;
  batch_id?: string | null;
  max_uses?: number | null;
  used_count: number;
  valid_from: string;
  valid_until?: string | null;
  is_active: boolean;
}

export interface Enquiry {
  id: string;
  student_name: string;
  email: string;
  phone: string;
  audience_type: string;
  interested_course_id?: string | null;
  preferred_batch_id?: string | null;
  message?: string | null;
  source: string;
  assigned_admin_id?: string | null;
  follow_up_date?: string | null;
  lead_status:
    | "new"
    | "contacted"
    | "interested"
    | "follow_up"
    | "converted"
    | "not_interested"
    | "closed";
  converted_student_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnquiryNote {
  id: string;
  enquiry_id: string;
  admin_user_id?: string | null;
  admin_name?: string | null;
  note: string;
  created_at: string;
}

export interface EnquiryDetail {
  enquiry: Enquiry;
  course_name?: string | null;
  batch_name?: string | null;
  assigned_admin_name?: string | null;
  notes: EnquiryNote[];
}

export interface Testimonial {
  id: string;
  author_name: string;
  author_role: string;
  author_organization?: string | null;
  audience_type: "students" | "graduates" | "professionals";
  course_id?: string | null;
  quote: string;
  rating: number;
  photo_url?: string | null;
  is_featured: boolean;
  is_published: boolean;
  sort_order: number;
}

export interface CmsSection {
  id: string;
  page_id: string;
  section_key: string;
  title?: string | null;
  subtitle?: string | null;
  content: Record<string, unknown>;
  sort_order: number;
  is_visible: boolean;
}

export interface CmsPageWithSections {
  page: {
    id: string;
    slug: string;
    title: string;
    seo_title?: string | null;
    seo_description?: string | null;
    is_published: boolean;
  };
  sections: CmsSection[];
}

export interface DashboardOverview {
  total_courses: number;
  published_courses: number;
  active_batches: number;
  upcoming_batches: number;
  total_enquiries: number;
  new_enquiries: number;
  total_students: number;
  active_enrolments: number;
  total_revenue: string;
  pending_balance: string;
  recent_enquiries: Array<{
    id: string;
    student_name: string;
    email: string;
    phone: string;
    audience_type: string;
    lead_status: string;
    course_name?: string | null;
    created_at: string;
  }>;
  upcoming_batch_starts: Array<{
    id: string;
    name: string;
    batch_code: string;
    course_name: string;
    start_date: string;
    max_capacity: number;
    available_seats: number;
    status: string;
  }>;
  admission_stats: Array<{
    month: string;
    enrolments: number;
    revenue: string;
  }>;
  enquiry_funnel: Array<{
    lead_status: string;
    count: number;
  }>;
}

export interface ReportPayload {
  report_type: string;
  title: string;
  columns: string[];
  rows: string[][];
}

export interface AdminUserSummary {
  id: string;
  role_id: string;
  role_code: string;
  role_name: string;
  full_name: string;
  email: string;
  phone?: string | null;
  is_active: boolean;
  last_login_at?: string | null;
  created_at: string;
}

export interface RoleWithPermissions {
  role: {
    id: string;
    code: string;
    name: string;
    description?: string | null;
    is_system: boolean;
  };
  permission_ids: string[];
  permission_codes: string[];
}

export interface Permission {
  id: string;
  code: string;
  module: string;
  name: string;
  description?: string | null;
}

export interface ApplicationSetting {
  id: string;
  setting_key: string;
  setting_value: Record<string, unknown>;
  category: string;
  description?: string | null;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id?: string | null;
  actor_email?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface MediaFile {
  id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  file_url: string;
  folder: string;
  created_at: string;
}
