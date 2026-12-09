-- SkillWalk Initial Normalized MySQL 8.4 Schema
-- All tables use CHAR(36) UUID primary keys, explicit foreign keys,
-- InnoDB engine, and utf8mb4_unicode_ci charset.

CREATE DATABASE IF NOT EXISTS skillwalk_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE skillwalk_db;

-- ============================================================================
-- 1. RBAC & ADMIN USERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS roles (
    id CHAR(36) PRIMARY KEY,
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    is_system TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
    id CHAR(36) PRIMARY KEY,
    code VARCHAR(100) NOT NULL UNIQUE,
    module VARCHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id CHAR(36) NOT NULL,
    permission_id CHAR(36) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_users (
    id CHAR(36) PRIMARY KEY,
    role_id CHAR(36) NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,
    phone VARCHAR(40),
    avatar_url TEXT,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_login_at DATETIME(3),
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_admin_users_role_id (role_id),
    INDEX idx_admin_users_email (email),
    CONSTRAINT fk_admin_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id CHAR(36) PRIMARY KEY,
    admin_user_id CHAR(36) NOT NULL,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at DATETIME(3) NOT NULL,
    revoked_at DATETIME(3),
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_refresh_tokens_user (admin_user_id),
    CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (admin_user_id) REFERENCES admin_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. COURSES & CATEGORIES
-- ============================================================================

CREATE TABLE IF NOT EXISTS course_categories (
    id CHAR(36) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(140) NOT NULL,
    description TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_course_categories_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS courses (
    id CHAR(36) PRIMARY KEY,
    category_id CHAR(36),
    offering_type ENUM('workshop', 'course', 'cohort', 'webinar') NOT NULL DEFAULT 'course',
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(220) NOT NULL,
    short_description VARCHAR(500) NOT NULL,
    full_description TEXT NOT NULL,
    target_audience ENUM('students', 'graduates', 'professionals', 'all') NOT NULL,
    level ENUM('beginner', 'intermediate', 'advanced', 'all_levels') NOT NULL,
    duration_label VARCHAR(80) NOT NULL,
    duration_hours INT NOT NULL DEFAULT 0,
    learning_mode ENUM('online', 'offline', 'hybrid') NOT NULL,
    language VARCHAR(60) NOT NULL DEFAULT 'English',
    thumbnail_url TEXT,
    banner_url TEXT,
    learning_outcomes JSON NOT NULL,
    prerequisites JSON NOT NULL,
    eligibility TEXT,
    certificate_available TINYINT(1) NOT NULL DEFAULT 1,
    is_featured TINYINT(1) NOT NULL DEFAULT 0,
    status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
    seo_title VARCHAR(200),
    seo_description VARCHAR(500),
    standard_price DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    discount_percentage DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    registration_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    installment_options JSON NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    offer_title VARCHAR(160),
    offer_valid_until DATETIME(3),
    published_at DATETIME(3),
    created_by CHAR(36),
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_courses_slug (slug),
    INDEX idx_courses_category_id (category_id),
    INDEX idx_courses_status (status),
    CONSTRAINT fk_courses_category FOREIGN KEY (category_id) REFERENCES course_categories(id) ON DELETE SET NULL,
    CONSTRAINT fk_courses_created_by FOREIGN KEY (created_by) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. BATCHES & SCHEDULES
-- ============================================================================

CREATE TABLE IF NOT EXISTS batches (
    id CHAR(36) PRIMARY KEY,
    course_id CHAR(36) NOT NULL,
    name VARCHAR(180) NOT NULL,
    batch_code VARCHAR(80) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    registration_open_date DATE,
    registration_close_date DATE,
    class_start_time TIME NOT NULL,
    class_end_time TIME NOT NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    days_of_week JSON NOT NULL,
    duration_label VARCHAR(80) NOT NULL,
    learning_mode ENUM('online', 'offline', 'hybrid') NOT NULL,
    venue_details TEXT,
    meeting_url TEXT,
    max_capacity INT NOT NULL,
    available_seats INT NOT NULL,
    status ENUM('draft', 'upcoming', 'registration_open', 'filling_fast', 'full', 'ongoing', 'completed', 'cancelled') NOT NULL DEFAULT 'draft',
    registration_status ENUM('not_opened', 'open', 'closing_soon', 'closed') NOT NULL DEFAULT 'not_opened',
    batch_fee DECIMAL(12, 2),
    discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    discount_percentage DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    early_bird_price DECIMAL(12, 2),
    early_bird_valid_until DATETIME(3),
    registration_fee DECIMAL(12, 2),
    installment_options JSON,
    currency VARCHAR(10),
    tax_rate DECIMAL(5, 2),
    offer_title VARCHAR(160),
    offer_valid_until DATETIME(3),
    created_by CHAR(36),
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_batches_course_id (course_id),
    INDEX idx_batches_code (batch_code),
    INDEX idx_batches_status (status),
    CONSTRAINT fk_batches_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_batches_created_by FOREIGN KEY (created_by) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS batch_schedules (
    id CHAR(36) PRIMARY KEY,
    batch_id CHAR(36) NOT NULL,
    day_of_week VARCHAR(20) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    session_title VARCHAR(160),
    venue_or_link TEXT,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_batch_schedules_batch_id (batch_id),
    CONSTRAINT fk_batch_schedules_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. CURRICULUM
-- ============================================================================

CREATE TABLE IF NOT EXISTS curriculum_modules (
    id CHAR(36) PRIMARY KEY,
    course_id CHAR(36) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    duration_minutes INT NOT NULL DEFAULT 0,
    learning_outcomes JSON NOT NULL,
    is_published TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_curriculum_modules_course_id (course_id),
    CONSTRAINT fk_curriculum_modules_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS curriculum_lessons (
    id CHAR(36) PRIMARY KEY,
    module_id CHAR(36) NOT NULL,
    chapter_title VARCHAR(200),
    title VARCHAR(200) NOT NULL,
    description TEXT,
    topics JSON NOT NULL,
    learning_outcomes JSON NOT NULL,
    duration_minutes INT NOT NULL DEFAULT 0,
    sort_order INT NOT NULL DEFAULT 0,
    supporting_document_url TEXT,
    supporting_document_name VARCHAR(255),
    is_published TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_curriculum_lessons_module_id (module_id),
    CONSTRAINT fk_curriculum_lessons_module FOREIGN KEY (module_id) REFERENCES curriculum_modules(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. TRAINERS & ASSIGNMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS trainers (
    id CHAR(36) PRIMARY KEY,
    admin_user_id CHAR(36),
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(40),
    headline VARCHAR(200) NOT NULL,
    bio TEXT NOT NULL,
    photo_url TEXT,
    expertise JSON NOT NULL,
    years_experience INT NOT NULL DEFAULT 0,
    availability_status ENUM('available', 'partially_available', 'unavailable') NOT NULL DEFAULT 'available',
    availability_notes TEXT,
    linkedin_url TEXT,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_trainers_email (email),
    CONSTRAINT fk_trainers_admin_user FOREIGN KEY (admin_user_id) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trainer_batches (
    id CHAR(36) PRIMARY KEY,
    trainer_id CHAR(36) NOT NULL,
    batch_id CHAR(36) NOT NULL,
    role ENUM('lead', 'co_trainer', 'mentor') NOT NULL DEFAULT 'lead',
    assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY uq_trainer_batch (trainer_id, batch_id),
    INDEX idx_trainer_batches_batch_id (batch_id),
    CONSTRAINT fk_trainer_batches_trainer FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE,
    CONSTRAINT fk_trainer_batches_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. STUDENTS, COUPONS, ENROLMENTS & PAYMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS students (
    id CHAR(36) PRIMARY KEY,
    student_code VARCHAR(40) NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    audience_type ENUM('students', 'graduates', 'professionals') NOT NULL,
    city VARCHAR(120),
    organization_or_college VARCHAR(200),
    status ENUM('active', 'inactive', 'graduated', 'suspended') NOT NULL DEFAULT 'active',
    internal_notes TEXT,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_students_email (email),
    INDEX idx_students_code (student_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupons (
    id CHAR(36) PRIMARY KEY,
    code VARCHAR(64) NOT NULL,
    description TEXT,
    discount_type ENUM('percentage', 'fixed') NOT NULL,
    discount_value DECIMAL(12, 2) NOT NULL,
    max_discount_amount DECIMAL(12, 2),
    min_order_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    course_id CHAR(36),
    batch_id CHAR(36),
    max_uses INT,
    used_count INT NOT NULL DEFAULT 0,
    valid_from DATETIME(3),
    valid_until DATETIME(3),
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_coupons_code (code),
    CONSTRAINT fk_coupons_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_coupons_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrolments (
    id CHAR(36) PRIMARY KEY,
    enrolment_number VARCHAR(48) NOT NULL UNIQUE,
    student_id CHAR(36) NOT NULL,
    course_id CHAR(36) NOT NULL,
    batch_id CHAR(36) NOT NULL,
    coupon_id CHAR(36),
    base_amount DECIMAL(12, 2) NOT NULL,
    discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    coupon_discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    registration_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    total_payable DECIMAL(12, 2) NOT NULL,
    amount_paid DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    payment_plan ENUM('full', 'installment') NOT NULL DEFAULT 'full',
    payment_status ENUM('pending', 'partial', 'paid', 'refunded', 'failed') NOT NULL DEFAULT 'pending',
    status ENUM('pending', 'confirmed', 'waitlisted', 'cancelled', 'completed') NOT NULL DEFAULT 'confirmed',
    enrolled_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    confirmed_at DATETIME(3),
    cancelled_at DATETIME(3),
    notes TEXT,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_enrolments_student_id (student_id),
    INDEX idx_enrolments_course_id (course_id),
    INDEX idx_enrolments_batch_id (batch_id),
    CONSTRAINT fk_enrolments_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_enrolments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
    CONSTRAINT fk_enrolments_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE RESTRICT,
    CONSTRAINT fk_enrolments_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
    id CHAR(36) PRIMARY KEY,
    enrolment_id CHAR(36) NOT NULL,
    student_id CHAR(36) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    payment_method ENUM('card', 'upi', 'bank_transfer', 'cash', 'online_gateway') NOT NULL,
    transaction_reference VARCHAR(120),
    installment_number INT,
    status ENUM('pending', 'completed', 'failed', 'refunded') NOT NULL DEFAULT 'completed',
    paid_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    recorded_by CHAR(36),
    notes TEXT,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_payments_enrolment_id (enrolment_id),
    INDEX idx_payments_student_id (student_id),
    CONSTRAINT fk_payments_enrolment FOREIGN KEY (enrolment_id) REFERENCES enrolments(id) ON DELETE CASCADE,
    CONSTRAINT fk_payments_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_payments_recorded_by FOREIGN KEY (recorded_by) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. ENQUIRIES & LEAD PIPELINE
-- ============================================================================

CREATE TABLE IF NOT EXISTS enquiries (
    id CHAR(36) PRIMARY KEY,
    student_name VARCHAR(160) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    audience_type ENUM('students', 'graduates', 'professionals', 'other') NOT NULL,
    interested_course_id CHAR(36),
    preferred_batch_id CHAR(36),
    message TEXT,
    source VARCHAR(64) NOT NULL DEFAULT 'website',
    assigned_admin_id CHAR(36),
    follow_up_date DATETIME(3),
    lead_status ENUM('new', 'contacted', 'interested', 'follow_up', 'converted', 'not_interested', 'closed') NOT NULL DEFAULT 'new',
    converted_student_id CHAR(36),
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    INDEX idx_enquiries_status (lead_status),
    CONSTRAINT fk_enquiries_course FOREIGN KEY (interested_course_id) REFERENCES courses(id) ON DELETE SET NULL,
    CONSTRAINT fk_enquiries_batch FOREIGN KEY (preferred_batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_enquiries_admin FOREIGN KEY (assigned_admin_id) REFERENCES admin_users(id) ON DELETE SET NULL,
    CONSTRAINT fk_enquiries_student FOREIGN KEY (converted_student_id) REFERENCES students(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enquiry_notes (
    id CHAR(36) PRIMARY KEY,
    enquiry_id CHAR(36) NOT NULL,
    admin_user_id CHAR(36),
    note TEXT NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_enquiry_notes_enquiry_id (enquiry_id),
    CONSTRAINT fk_enquiry_notes_enquiry FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE CASCADE,
    CONSTRAINT fk_enquiry_notes_admin FOREIGN KEY (admin_user_id) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 8. TESTIMONIALS, CMS, MEDIA, AUDIT LOGS & SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS testimonials (
    id CHAR(36) PRIMARY KEY,
    author_name VARCHAR(160) NOT NULL,
    author_role VARCHAR(160) NOT NULL,
    author_organization VARCHAR(160),
    audience_type ENUM('students', 'graduates', 'professionals') NOT NULL,
    course_id CHAR(36),
    quote TEXT NOT NULL,
    rating TINYINT NOT NULL DEFAULT 5,
    photo_url TEXT,
    is_featured TINYINT(1) NOT NULL DEFAULT 0,
    is_published TINYINT(1) NOT NULL DEFAULT 1,
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    CONSTRAINT fk_testimonials_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cms_pages (
    id CHAR(36) PRIMARY KEY,
    slug VARCHAR(120) NOT NULL UNIQUE,
    title VARCHAR(200) NOT NULL,
    seo_title VARCHAR(200),
    seo_description VARCHAR(500),
    is_published TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cms_sections (
    id CHAR(36) PRIMARY KEY,
    page_id CHAR(36) NOT NULL,
    section_key VARCHAR(120) NOT NULL,
    title VARCHAR(250),
    subtitle TEXT,
    content JSON NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_visible TINYINT(1) NOT NULL DEFAULT 1,
    updated_by CHAR(36),
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY uq_cms_page_section (page_id, section_key),
    CONSTRAINT fk_cms_sections_page FOREIGN KEY (page_id) REFERENCES cms_pages(id) ON DELETE CASCADE,
    CONSTRAINT fk_cms_sections_updated_by FOREIGN KEY (updated_by) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_files (
    id CHAR(36) PRIMARY KEY,
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) NOT NULL UNIQUE,
    mime_type VARCHAR(120) NOT NULL,
    size_bytes BIGINT NOT NULL,
    file_url TEXT NOT NULL,
    folder VARCHAR(64) NOT NULL DEFAULT 'general',
    uploaded_by CHAR(36),
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3),
    CONSTRAINT fk_media_files_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
    id CHAR(36) PRIMARY KEY,
    actor_id CHAR(36),
    actor_email VARCHAR(255),
    action VARCHAR(120) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id CHAR(36),
    details JSON NOT NULL,
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_audit_logs_entity (entity_type, entity_id),
    INDEX idx_audit_logs_created_at (created_at),
    CONSTRAINT fk_audit_logs_actor FOREIGN KEY (actor_id) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS application_settings (
    id CHAR(36) PRIMARY KEY,
    setting_key VARCHAR(120) NOT NULL UNIQUE,
    setting_value JSON NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'general',
    description TEXT,
    updated_by CHAR(36),
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_application_settings_updated_by FOREIGN KEY (updated_by) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
