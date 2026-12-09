-- SkillWalk Idempotent Table Verification Script
-- Safe to execute multiple times; does not drop, truncate, or modify existing tables.

USE skillwalk_db;

-- 1. Students table: stores learner profiles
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

-- 2. Coupons table: stores discount codes for courses/batches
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

-- 3. Batches table: stores cohort schedules, seat capacity, and registration status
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

-- 4. Enrolments table: links students, courses, batches, and coupons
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

-- 5. Payments table: tracks payment transactions per enrolment and student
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
