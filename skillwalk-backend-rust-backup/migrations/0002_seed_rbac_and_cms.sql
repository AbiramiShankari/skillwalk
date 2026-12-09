-- Seed System RBAC Roles, Granular Permissions, Default Application Settings, and Editable CMS Structure
-- Note: No hardcoded courses, batches, or fake students are seeded here.

-- 1. System Roles
INSERT INTO roles (code, name, description, is_system) VALUES
    ('super_admin', 'Super Admin', 'Full unrestricted access across all modules, RBAC, and system settings.', TRUE),
    ('admin', 'Admin', 'Full operational access across courses, batches, students, enquiries, CMS, and reports.', TRUE),
    ('course_manager', 'Course Manager', 'Manages courses, categories, curriculum, trainers, and batches.', TRUE),
    ('admission_manager', 'Admission Manager', 'Manages enquiries, student profiles, enrolments, payments, and admission reports.', TRUE),
    ('trainer', 'Trainer', 'Views assigned batches, curriculum, and enrolled student rosters.', TRUE)
ON CONFLICT (code) DO NOTHING;

-- 2. Granular Permissions
INSERT INTO permissions (code, module, name, description) VALUES
    ('dashboard.view', 'dashboard', 'View Dashboard', 'Access administrative KPIs and overview charts'),
    ('courses.view', 'courses', 'View Courses', 'View all courses including drafts and archived'),
    ('courses.manage', 'courses', 'Manage Courses', 'Create, edit, duplicate, publish, and archive courses'),
    ('batches.view', 'batches', 'View Batches', 'View batches, schedules, and seat allocations'),
    ('batches.manage', 'batches', 'Manage Batches', 'Create, edit, schedule, and manage batch statuses and pricing'),
    ('curriculum.view', 'curriculum', 'View Curriculum', 'View modules, chapters, lessons, and documents'),
    ('curriculum.manage', 'curriculum', 'Manage Curriculum', 'Create, edit, reorder, publish, and upload curriculum assets'),
    ('trainers.view', 'trainers', 'View Trainers', 'View trainer profiles and batch assignments'),
    ('trainers.manage', 'trainers', 'Manage Trainers', 'Create, edit, and assign trainers to batches'),
    ('students.view', 'students', 'View Students', 'View student profiles and enrolment histories'),
    ('students.manage', 'students', 'Manage Students', 'Create, update student records, enrolments, and payments'),
    ('enquiries.view', 'enquiries', 'View Enquiries', 'View incoming enquiries and lead notes'),
    ('enquiries.manage', 'enquiries', 'Manage Enquiries', 'Update lead statuses, assign admins, add notes, convert leads'),
    ('pricing.manage', 'pricing', 'Manage Pricing & Coupons', 'Configure discounts, offers, and coupon codes'),
    ('cms.view', 'cms', 'View Website CMS', 'View CMS pages, sections, FAQs, and testimonials'),
    ('cms.manage', 'cms', 'Manage Website CMS', 'Edit homepage content, banners, FAQs, contact details, and testimonials'),
    ('reports.view', 'reports', 'View & Export Reports', 'Access analytics reports and export Excel/PDF files'),
    ('users.manage', 'users', 'Manage Admin Users & Roles', 'Create/update admin accounts and configure role permissions'),
    ('settings.manage', 'settings', 'Manage Application Settings', 'Update global platform settings, taxes, and backup controls'),
    ('audit.view', 'audit', 'View Audit Logs', 'Inspect administrative audit trails'),
    ('uploads.manage', 'uploads', 'Manage File Uploads', 'Upload images and curriculum documents')
ON CONFLICT (code) DO NOTHING;

-- 3. Default Role -> Permission Mappings
-- Super Admin: all permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.code = 'super_admin'
ON CONFLICT DO NOTHING;

-- Admin: everything except user/role management (or includes users.manage if needed; keeping settings/users configurable)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.code = 'admin' AND p.code <> 'users.manage'
ON CONFLICT DO NOTHING;

-- Course Manager
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'dashboard.view', 'courses.view', 'courses.manage', 'batches.view', 'batches.manage',
    'curriculum.view', 'curriculum.manage', 'trainers.view', 'trainers.manage',
    'pricing.manage', 'uploads.manage', 'reports.view'
) WHERE r.code = 'course_manager'
ON CONFLICT DO NOTHING;

-- Admission Manager
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'dashboard.view', 'courses.view', 'batches.view', 'students.view', 'students.manage',
    'enquiries.view', 'enquiries.manage', 'pricing.manage', 'reports.view'
) WHERE r.code = 'admission_manager'
ON CONFLICT DO NOTHING;

-- Trainer
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'dashboard.view', 'courses.view', 'batches.view', 'curriculum.view', 'trainers.view', 'students.view'
) WHERE r.code = 'trainer'
ON CONFLICT DO NOTHING;

-- 4. Default Application Settings
INSERT INTO application_settings (setting_key, setting_value, category, description) VALUES
    ('brand', '{"name":"Skillwalk","tagline":"Learn. Grow. Move Forward.","support_email":"admissions@skillwalk.com","support_phone":"+91 98765 43210","address":"Skillwalk Learning Campus, Bengaluru & Coimbatore, India"}', 'general', 'Primary brand and contact identity'),
    ('pricing_defaults', '{"default_currency":"INR","default_tax_rate":18.0,"allow_installments":true}', 'pricing', 'Default currency and GST/tax configuration'),
    ('enrolment_rules', '{"auto_filling_fast_threshold_percent":20,"allow_waitlist":true}', 'admissions', 'Seat reservation and batch status automation thresholds'),
    ('backup_policy', '{"schedule":"Daily 02:00 UTC","retention_days":30,"last_verified_at":null}', 'system', 'PostgreSQL backup policy metadata')
ON CONFLICT (setting_key) DO NOTHING;

-- 5. Default Editable CMS Pages & Sections (managed via /admin/website)
INSERT INTO cms_pages (slug, title, seo_title, seo_description, is_published) VALUES
    ('home', 'Home', 'Skillwalk — Learn. Grow. Move Forward.', 'Modern learning, professional development and career growth platform serving students, graduates and working professionals.', TRUE),
    ('global', 'Global Header, Footer & Contact', 'Skillwalk Global Content', 'Shared footer, contact details, social links, and promotional banner.', TRUE),
    ('for-students', 'For Students', 'Skillwalk For Students — Build Career-Ready Foundations', 'Practical, mentor-led programs tailored for college and university students.', TRUE),
    ('for-graduates', 'For Graduates', 'Skillwalk For Graduates — Launch Your Career with Confidence', 'Job-ready accelerators, portfolio sprints, and placement preparation for fresh graduates.', TRUE),
    ('for-professionals', 'For Professionals', 'Skillwalk For Professionals — Upskill Without Pausing Work', 'Flexible evening and weekend cohorts built for working professionals.', TRUE),
    ('contact', 'Contact Skillwalk', 'Contact Skillwalk — Admissions & Career Guidance', 'Get in touch with Skillwalk admissions advisors for course guidance and batch schedules.', TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO cms_sections (page_id, section_key, title, subtitle, content, sort_order, is_visible)
SELECT p.id, v.section_key, v.title, v.subtitle, v.content::jsonb, v.sort_order, TRUE
FROM cms_pages p
JOIN (VALUES
    ('home', 'hero', 'Learn. Grow. Move Forward.', 'Industry-aligned cohorts, live mentorship, and structured career acceleration for ambitious students, graduates, and working professionals.', '{"cta_primary_text":"Explore Courses","cta_primary_href":"/courses","cta_secondary_text":"Talk to an Advisor","cta_secondary_href":"/contact","hero_image_url":"https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1400&q=80","highlight_badge":"Cohort Admissions Open"}', 1),
    ('home', 'audience', 'Designed for Every Stage of Your Career', 'Choose a learning pathway tailored to where you are today and where you want to go next.', '{"items":[{"key":"students","title":"For Students","description":"Build real-world technical and problem-solving foundations alongside your degree.","href":"/for-students","cta":"Student Pathways"},{"key":"graduates","title":"For Graduates","description":"Bridge the campus-to-corporate gap with capstone projects and interview readiness.","href":"/for-graduates","cta":"Graduate Accelerators"},{"key":"professionals","title":"For Professionals","description":"Upgrade into high-impact roles with flexible weekend and hybrid executive cohorts.","href":"/for-professionals","cta":"Executive Upskilling"}]}', 2),
    ('home', 'why_skillwalk', 'Why Skillwalk', 'Built around measurable mastery, small-cohort mentorship, and transparent outcomes.', '{"points":[{"title":"Live Practitioner Mentors","description":"Learn directly from engineers, product leaders, and domain specialists active in industry."},{"title":"Structured Cohort Batches","description":"Fixed schedules, live labs, peer accountability, and dedicated doubt-clearing sessions."},{"title":"Transparent Pricing & Seats","description":"Clear batch timelines, real-time seat availability, and flexible instalment options."},{"title":"Career & Portfolio Readiness","description":"Every module culminates in applied deliverables reviewed against hiring benchmarks."}]}', 3),
    ('home', 'brand_philosophy', 'Our Philosophy', 'Real career momentum comes from guided practice, honest feedback, and continuous forward motion.', '{"body":"Skillwalk exists to close the gap between passive learning and real workplace capability. Whether you are taking your first step in college, transitioning out of university, or leveling up mid-career, our curriculum and mentors meet you with clarity and structure.","image_url":"https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=1200&q=80"}', 4),
    ('home', 'faqs', 'Frequently Asked Questions', 'Clear answers on cohorts, schedules, fees, and admissions.', '{"items":[{"question":"How do Skillwalk batches work?","answer":"Each course runs in structured cohorts with fixed start dates, live session timings, and capped seats so every learner gets direct mentor attention."},{"question":"Can I switch between online and hybrid modes?","answer":"Batch learning modes are clearly listed on each batch card. Reach out to our admissions desk for hybrid or cohort transfer options."},{"question":"Are instalment plans available?","answer":"Yes. Eligible courses and batches display transparent instalment options and early-bird offers directly on the course details page."}]}', 5),
    ('global', 'promo_banner', 'Admissions & Career Advisory', 'Need help selecting the right cohort? Speak with a Skillwalk learning advisor.', '{"enabled":true,"text":"New cohort registrations open — view upcoming batch schedules and early-bird offers.","cta_text":"Browse Courses","cta_href":"/courses"}', 1),
    ('global', 'contact_details', 'Skillwalk Admissions Desk', 'Connect with our team for syllabus walkthroughs, batch schedules, and corporate enquiries.', '{"email":"admissions@skillwalk.com","phone":"+91 98765 43210","address":"42 Residency Road, Bengaluru, Karnataka 560025","office_hours":"Mon - Sat, 9:30 AM - 6:30 PM IST"}', 2),
    ('global', 'social_links', 'Connect With Skillwalk', 'Follow Skillwalk updates and learner stories.', '{"linkedin":"https://linkedin.com","youtube":"https://youtube.com","instagram":"https://instagram.com","x":"https://x.com"}', 3),
    ('global', 'footer', 'Skillwalk', 'Learn. Grow. Move Forward.', '{"about_text":"A modern learning, professional development, and career growth platform serving students, graduates, and working professionals.","copyright":"Skillwalk Learning. All rights reserved."}', 4)
) AS v(page_slug, section_key, title, subtitle, content, sort_order)
ON p.slug = v.page_slug
ON CONFLICT (page_id, section_key) DO NOTHING;
