-- Skillwalk Initial Normalized PostgreSQL Schema
-- All tables use UUID primary keys, explicit foreign keys, created_at/updated_at timestamps,
-- soft deletion where appropriate, and constraints for data integrity.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Automatic updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 1. RBAC & ADMIN USERS
-- ============================================================================

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    is_system BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_roles_updated_at
BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(100) NOT NULL UNIQUE,
    module VARCHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_permissions_updated_at
BEFORE UPDATE ON permissions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES roles(id),
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,
    phone VARCHAR(40),
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_admin_users_email_active
    ON admin_users (LOWER(email)) WHERE deleted_at IS NULL;
CREATE INDEX idx_admin_users_role_id ON admin_users(role_id);

CREATE TRIGGER trg_admin_users_updated_at
BEFORE UPDATE ON admin_users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(admin_user_id);

-- ============================================================================
-- 2. COURSES & CATEGORIES
-- ============================================================================

CREATE TABLE course_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(140) NOT NULL,
    description TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_course_categories_slug_active
    ON course_categories (LOWER(slug)) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_course_categories_updated_at
BEFORE UPDATE ON course_categories FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID REFERENCES course_categories(id) ON DELETE SET NULL,
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(220) NOT NULL,
    short_description VARCHAR(500) NOT NULL,
    full_description TEXT NOT NULL,
    target_audience VARCHAR(32) NOT NULL CHECK (target_audience IN ('students', 'graduates', 'professionals', 'all')),
    level VARCHAR(32) NOT NULL CHECK (level IN ('beginner', 'intermediate', 'advanced', 'all_levels')),
    duration_label VARCHAR(80) NOT NULL,
    duration_hours INT NOT NULL DEFAULT 0 CHECK (duration_hours >= 0),
    learning_mode VARCHAR(24) NOT NULL CHECK (learning_mode IN ('online', 'offline', 'hybrid')),
    language VARCHAR(60) NOT NULL DEFAULT 'English',
    thumbnail_url TEXT,
    banner_url TEXT,
    learning_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
    prerequisites JSONB NOT NULL DEFAULT '[]'::jsonb,
    eligibility TEXT,
    certificate_available BOOLEAN NOT NULL DEFAULT TRUE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    seo_title VARCHAR(200),
    seo_description VARCHAR(500),
    -- Standard Pricing Configuration
    standard_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (standard_price >= 0),
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    discount_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
    registration_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (registration_fee >= 0),
    installment_options JSONB NOT NULL DEFAULT '[]'::jsonb,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
    offer_title VARCHAR(160),
    offer_valid_until TIMESTAMPTZ,
    published_at TIMESTAMPTZ,
    created_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_courses_slug_active
    ON courses (LOWER(slug)) WHERE deleted_at IS NULL;
CREATE INDEX idx_courses_status ON courses(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_courses_audience ON courses(target_audience) WHERE deleted_at IS NULL;
CREATE INDEX idx_courses_category ON courses(category_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_courses_featured ON courses(is_featured) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_courses_updated_at
BEFORE UPDATE ON courses FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 3. BATCHES & SCHEDULES
-- ============================================================================

CREATE TABLE batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    name VARCHAR(180) NOT NULL,
    batch_code VARCHAR(80) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    registration_open_date DATE,
    registration_close_date DATE,
    class_start_time TIME NOT NULL,
    class_end_time TIME NOT NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    days_of_week JSONB NOT NULL DEFAULT '[]'::jsonb,
    duration_label VARCHAR(80) NOT NULL,
    learning_mode VARCHAR(24) NOT NULL CHECK (learning_mode IN ('online', 'offline', 'hybrid')),
    venue_details TEXT,
    meeting_url TEXT,
    max_capacity INT NOT NULL CHECK (max_capacity > 0),
    available_seats INT NOT NULL CHECK (available_seats >= 0),
    status VARCHAR(32) NOT NULL DEFAULT 'draft' CHECK (
        status IN ('draft', 'upcoming', 'registration_open', 'filling_fast', 'full', 'ongoing', 'completed', 'cancelled')
    ),
    registration_status VARCHAR(24) NOT NULL DEFAULT 'not_opened' CHECK (
        registration_status IN ('not_opened', 'open', 'closing_soon', 'closed')
    ),
    -- Batch-specific pricing overrides (falls back to course pricing if null)
    batch_fee NUMERIC(12, 2) CHECK (batch_fee IS NULL OR batch_fee >= 0),
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    discount_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
    early_bird_price NUMERIC(12, 2) CHECK (early_bird_price IS NULL OR early_bird_price >= 0),
    early_bird_valid_until TIMESTAMPTZ,
    registration_fee NUMERIC(12, 2) CHECK (registration_fee IS NULL OR registration_fee >= 0),
    installment_options JSONB,
    currency VARCHAR(10),
    tax_rate NUMERIC(5, 2) CHECK (tax_rate IS NULL OR (tax_rate >= 0 AND tax_rate <= 100)),
    offer_title VARCHAR(160),
    offer_valid_until TIMESTAMPTZ,
    created_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CHECK (end_date >= start_date),
    CHECK (available_seats <= max_capacity)
);

CREATE UNIQUE INDEX uq_batches_code_active
    ON batches (UPPER(batch_code)) WHERE deleted_at IS NULL;
CREATE INDEX idx_batches_course_id ON batches(course_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_batches_status ON batches(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_batches_start_date ON batches(start_date) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_batches_updated_at
BEFORE UPDATE ON batches FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE batch_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    day_of_week VARCHAR(20) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    session_title VARCHAR(180),
    venue_or_link TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_batch_schedules_batch_id ON batch_schedules(batch_id);

CREATE TRIGGER trg_batch_schedules_updated_at
BEFORE UPDATE ON batch_schedules FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 4. CURRICULUM
-- ============================================================================

CREATE TABLE curriculum_modules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    duration_minutes INT NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
    learning_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_curriculum_modules_course ON curriculum_modules(course_id, sort_order) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_curriculum_modules_updated_at
BEFORE UPDATE ON curriculum_modules FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE curriculum_lessons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_id UUID NOT NULL REFERENCES curriculum_modules(id) ON DELETE CASCADE,
    chapter_title VARCHAR(200),
    title VARCHAR(200) NOT NULL,
    description TEXT,
    topics JSONB NOT NULL DEFAULT '[]'::jsonb,
    learning_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
    duration_minutes INT NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
    sort_order INT NOT NULL DEFAULT 0,
    supporting_document_url TEXT,
    supporting_document_name VARCHAR(255),
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_curriculum_lessons_module ON curriculum_lessons(module_id, sort_order) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_curriculum_lessons_updated_at
BEFORE UPDATE ON curriculum_lessons FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 5. TRAINERS & ASSIGNMENTS
-- ============================================================================

CREATE TABLE trainers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(40),
    headline VARCHAR(200) NOT NULL,
    bio TEXT NOT NULL,
    photo_url TEXT,
    expertise JSONB NOT NULL DEFAULT '[]'::jsonb,
    years_experience INT NOT NULL DEFAULT 0 CHECK (years_experience >= 0),
    availability_status VARCHAR(32) NOT NULL DEFAULT 'available' CHECK (
        availability_status IN ('available', 'partially_available', 'unavailable')
    ),
    availability_notes TEXT,
    linkedin_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_trainers_email_active
    ON trainers (LOWER(email)) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_trainers_updated_at
BEFORE UPDATE ON trainers FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE trainer_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trainer_id UUID NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
    batch_id UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL DEFAULT 'lead' CHECK (role IN ('lead', 'co_trainer', 'mentor')),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (trainer_id, batch_id)
);

CREATE INDEX idx_trainer_batches_batch ON trainer_batches(batch_id);
CREATE INDEX idx_trainer_batches_trainer ON trainer_batches(trainer_id);

CREATE TRIGGER trg_trainer_batches_updated_at
BEFORE UPDATE ON trainer_batches FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 6. STUDENTS, COUPONS, ENROLMENTS & PAYMENTS
-- ============================================================================

CREATE TABLE students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_code VARCHAR(40) NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    audience_type VARCHAR(32) NOT NULL DEFAULT 'students' CHECK (
        audience_type IN ('students', 'graduates', 'professionals')
    ),
    city VARCHAR(120),
    organization_or_college VARCHAR(200),
    status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (
        status IN ('active', 'inactive', 'graduated', 'suspended')
    ),
    internal_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_students_email_active
    ON students (LOWER(email)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_students_code_active
    ON students (UPPER(student_code)) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_students_updated_at
BEFORE UPDATE ON students FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL,
    description TEXT,
    discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
    discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
    max_discount_amount NUMERIC(12, 2),
    min_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    course_id UUID REFERENCES courses(id) ON DELETE CASCADE,
    batch_id UUID REFERENCES batches(id) ON DELETE CASCADE,
    max_uses INT,
    used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    valid_until TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_coupons_code_active
    ON coupons (UPPER(code)) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_coupons_updated_at
BEFORE UPDATE ON coupons FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE enrolments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrolment_number VARCHAR(48) NOT NULL UNIQUE,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    batch_id UUID NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
    coupon_id UUID REFERENCES coupons(id) ON DELETE SET NULL,
    base_amount NUMERIC(12, 2) NOT NULL CHECK (base_amount >= 0),
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    coupon_discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (coupon_discount_amount >= 0),
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    registration_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (registration_fee >= 0),
    total_payable NUMERIC(12, 2) NOT NULL CHECK (total_payable >= 0),
    amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    payment_plan VARCHAR(24) NOT NULL DEFAULT 'full' CHECK (payment_plan IN ('full', 'installment')),
    payment_status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (
        payment_status IN ('pending', 'partial', 'paid', 'refunded', 'failed')
    ),
    status VARCHAR(24) NOT NULL DEFAULT 'confirmed' CHECK (
        status IN ('pending', 'confirmed', 'waitlisted', 'cancelled', 'completed')
    ),
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_enrolments_student ON enrolments(student_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_enrolments_batch ON enrolments(batch_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_enrolments_course ON enrolments(course_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_enrolments_status ON enrolments(status) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_enrolments_updated_at
BEFORE UPDATE ON enrolments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrolment_id UUID NOT NULL REFERENCES enrolments(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    payment_method VARCHAR(32) NOT NULL CHECK (
        payment_method IN ('card', 'upi', 'bank_transfer', 'cash', 'online_gateway')
    ),
    transaction_reference VARCHAR(160),
    installment_number INT NOT NULL DEFAULT 1,
    status VARCHAR(24) NOT NULL DEFAULT 'completed' CHECK (
        status IN ('pending', 'completed', 'failed', 'refunded')
    ),
    paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    recorded_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_enrolment ON payments(enrolment_id);
CREATE INDEX idx_payments_student ON payments(student_id);

CREATE TRIGGER trg_payments_updated_at
BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 7. ENQUIRIES & LEAD PIPELINE
-- ============================================================================

CREATE TABLE enquiries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_name VARCHAR(160) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    audience_type VARCHAR(32) NOT NULL DEFAULT 'students' CHECK (
        audience_type IN ('students', 'graduates', 'professionals', 'other')
    ),
    interested_course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
    preferred_batch_id UUID REFERENCES batches(id) ON DELETE SET NULL,
    message TEXT,
    source VARCHAR(80) NOT NULL DEFAULT 'website',
    assigned_admin_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    follow_up_date TIMESTAMPTZ,
    lead_status VARCHAR(32) NOT NULL DEFAULT 'new' CHECK (
        lead_status IN ('new', 'contacted', 'interested', 'follow_up', 'converted', 'not_interested', 'closed')
    ),
    converted_student_id UUID REFERENCES students(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_enquiries_status ON enquiries(lead_status) WHERE deleted_at IS NULL;
CREATE INDEX idx_enquiries_created_at ON enquiries(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_enquiries_assigned ON enquiries(assigned_admin_id) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_enquiries_updated_at
BEFORE UPDATE ON enquiries FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE enquiry_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enquiry_id UUID NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
    admin_user_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    note TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_enquiry_notes_enquiry ON enquiry_notes(enquiry_id, created_at DESC);

-- ============================================================================
-- 8. TESTIMONIALS, CMS, MEDIA, AUDIT LOGS & SETTINGS
-- ============================================================================

CREATE TABLE testimonials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_name VARCHAR(160) NOT NULL,
    author_role VARCHAR(160) NOT NULL,
    author_organization VARCHAR(180),
    audience_type VARCHAR(32) NOT NULL DEFAULT 'students' CHECK (
        audience_type IN ('students', 'graduates', 'professionals')
    ),
    course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
    quote TEXT NOT NULL,
    rating SMALLINT NOT NULL DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
    photo_url TEXT,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_testimonials_published ON testimonials(is_published, sort_order) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_testimonials_updated_at
BEFORE UPDATE ON testimonials FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE cms_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(120) NOT NULL UNIQUE,
    title VARCHAR(200) NOT NULL,
    seo_title VARCHAR(200),
    seo_description VARCHAR(500),
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_cms_pages_updated_at
BEFORE UPDATE ON cms_pages FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE cms_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES cms_pages(id) ON DELETE CASCADE,
    section_key VARCHAR(120) NOT NULL,
    title VARCHAR(250),
    subtitle TEXT,
    content JSONB NOT NULL DEFAULT '{}'::jsonb,
    sort_order INT NOT NULL DEFAULT 0,
    is_visible BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (page_id, section_key)
);

CREATE INDEX idx_cms_sections_page ON cms_sections(page_id, sort_order);

CREATE TRIGGER trg_cms_sections_updated_at
BEFORE UPDATE ON cms_sections FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE media_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) NOT NULL UNIQUE,
    mime_type VARCHAR(120) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
    file_url TEXT NOT NULL,
    folder VARCHAR(80) NOT NULL DEFAULT 'general',
    uploaded_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    actor_email VARCHAR(255),
    action VARCHAR(120) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_id);

CREATE TABLE application_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key VARCHAR(120) NOT NULL UNIQUE,
    setting_value JSONB NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'general',
    description TEXT,
    updated_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_application_settings_updated_at
BEFORE UPDATE ON application_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
