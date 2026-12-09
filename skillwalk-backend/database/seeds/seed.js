const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const env = require('../../src/config/env');
const { pool, query, queryOne } = require('../../src/config/database');

const PERMISSIONS = [
  ['dashboard.view', 'dashboard', 'View Dashboard'],
  ['courses.view', 'courses', 'View Courses'],
  ['courses.manage', 'courses', 'Manage Courses & Categories'],
  ['batches.view', 'batches', 'View Batches'],
  ['batches.manage', 'batches', 'Manage Batches & Schedules'],
  ['curriculum.view', 'curriculum', 'View Curriculum'],
  ['curriculum.manage', 'curriculum', 'Manage Curriculum'],
  ['trainers.view', 'trainers', 'View Trainers'],
  ['trainers.manage', 'trainers', 'Manage Trainers'],
  ['students.view', 'students', 'View Students & Enrolments'],
  ['students.manage', 'students', 'Manage Students, Enrolments & Payments'],
  ['enquiries.view', 'enquiries', 'View Enquiries'],
  ['enquiries.manage', 'enquiries', 'Manage Enquiries'],
  ['pricing.manage', 'pricing', 'Manage Pricing & Coupons'],
  ['cms.view', 'cms', 'View CMS & Testimonials'],
  ['cms.manage', 'cms', 'Manage CMS & Testimonials'],
  ['reports.view', 'reports', 'View & Export Reports'],
  ['users.manage', 'users', 'Manage Admin Users & RBAC'],
  ['settings.manage', 'settings', 'Manage Application Settings'],
  ['audit.view', 'audit', 'View Audit Logs'],
  ['uploads.manage', 'uploads', 'Upload & Manage Media Files'],
];

const ROLES = [
  ['super_admin', 'Super Admin', 'Full unrestricted access to all platform modules'],
  ['admin', 'Admin', 'Administrative access to all operational modules'],
  ['course_manager', 'Course Manager', 'Manages courses, batches, curriculum, and trainers'],
  ['admission_manager', 'Admission Manager', 'Manages enquiries, students, enrolments, and payments'],
  ['trainer', 'Trainer', 'Read-only access to assigned courses, batches, and students'],
];

const ROLE_PERMISSIONS = {
  super_admin: PERMISSIONS.map((p) => p[0]),
  admin: PERMISSIONS.map((p) => p[0]).filter((c) => c !== 'users.manage'),
  course_manager: [
    'dashboard.view', 'courses.view', 'courses.manage',
    'batches.view', 'batches.manage', 'curriculum.view', 'curriculum.manage',
    'trainers.view', 'trainers.manage', 'pricing.manage', 'uploads.manage', 'reports.view',
  ],
  admission_manager: [
    'dashboard.view', 'courses.view', 'batches.view',
    'students.view', 'students.manage', 'enquiries.view', 'enquiries.manage',
    'pricing.manage', 'reports.view',
  ],
  trainer: [
    'dashboard.view', 'courses.view', 'batches.view',
    'curriculum.view', 'trainers.view', 'students.view',
  ],
};

const SETTINGS = [
  [
    'brand',
    {
      name: 'Skillwalk',
      tagline: 'Career-Ready Tech & Industry Programs',
      support_email: 'admissions@skillwalk.com',
      support_phone: '+91 98765 43210',
      address: '42 Residency Road, Bengaluru, Karnataka 560025',
    },
    'general',
    'Brand identity and contact details',
  ],
  [
    'pricing_defaults',
    { currency: 'INR', tax_rate: 18.0, allow_installments: true },
    'pricing',
    'Default currency, tax rate, and installment rules',
  ],
  [
    'enrolment_rules',
    { auto_filling_fast_threshold_percent: 20, allow_waitlist: true },
    'enrolments',
    'Batch seat threshold and waitlist rules',
  ],
  [
    'backup_policy',
    { schedule: '0 2 * * *', retention_days: 30, last_verified_at: null },
    'system',
    'Automated database backup policy',
  ],
];

const CMS_PAGES = [
  ['home', 'Home Page', 'Skillwalk | Career-Ready Industry Programs'],
  ['global', 'Global Site Settings', 'Skillwalk'],
  ['for-students', 'For Students', 'Programs for College Students | Skillwalk'],
  ['for-graduates', 'For Graduates', 'Programs for Fresh Graduates | Skillwalk'],
  ['for-professionals', 'For Professionals', 'Programs for Working Professionals | Skillwalk'],
  ['contact', 'Contact Us', 'Contact Skillwalk Admissions'],
];

const CMS_SECTIONS = {
  home: [
    ['hero', 'Build Real-World Skills That Launch Careers', 'Cohort-based, mentor-led programs for students, graduates, and working professionals.', { cta_primary: 'Explore Courses', cta_secondary: 'Talk to an Advisor' }, 1],
    ['audience', 'Tailored Learning Pathways', 'Choose the track that matches your career stage.', { items: [] }, 2],
    ['why_skillwalk', 'Why Skillwalk', 'Industry-aligned curriculum with live mentorship and hands-on projects.', { points: [] }, 3],
    ['brand_philosophy', 'Our Philosophy', 'We bridge the gap between academic theory and production engineering.', {}, 4],
    ['faqs', 'Frequently Asked Questions', 'Everything you need to know about admissions, batches, and certification.', { items: [] }, 5],
  ],
  global: [
    ['promo_banner', 'New 2026 Cohorts Open', 'Early-bird scholarships available for upcoming batches.', { link: '/courses', cta: 'View Batches' }, 1],
    ['contact_details', 'Admissions Office', 'Reach out to our academic counselors.', { email: 'admissions@skillwalk.com', phone: '+91 98765 43210', address: '42 Residency Road, Bengaluru' }, 2],
    ['social_links', 'Connect With Us', '', { linkedin: 'https://linkedin.com', youtube: 'https://youtube.com', instagram: 'https://instagram.com' }, 3],
    ['footer', 'Skillwalk', 'Empowering learners across India with practical, mentor-led education.', { copyright: '© 2026 Skillwalk. All rights reserved.' }, 4],
  ],
};

async function seed() {
  console.log('Seeding Skillwalk MySQL database...');

  // 1. Permissions
  const permIdByCode = {};
  for (const [code, module, name] of PERMISSIONS) {
    const existing = await queryOne('SELECT id FROM permissions WHERE code = ?', [code]);
    if (existing) {
      permIdByCode[code] = existing.id;
    } else {
      const id = uuidv4();
      await query(
        'INSERT INTO permissions (id, code, module, name) VALUES (?, ?, ?, ?)',
        [id, code, module, name]
      );
      permIdByCode[code] = id;
    }
  }

  // 2. Roles & Role Permissions
  const roleIdByCode = {};
  for (const [code, name, description] of ROLES) {
    let existing = await queryOne('SELECT id FROM roles WHERE code = ?', [code]);
    if (!existing) {
      const id = uuidv4();
      await query(
        'INSERT INTO roles (id, code, name, description, is_system) VALUES (?, ?, ?, ?, 1)',
        [id, code, name, description]
      );
      roleIdByCode[code] = id;
    } else {
      roleIdByCode[code] = existing.id;
    }

    const perms = ROLE_PERMISSIONS[code] || [];
    for (const pCode of perms) {
      const pId = permIdByCode[pCode];
      if (pId) {
        await query(
          'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
          [roleIdByCode[code], pId]
        );
      }
    }
  }

  // 3. Application Settings
  for (const [key, value, category, description] of SETTINGS) {
    const existing = await queryOne('SELECT id FROM application_settings WHERE setting_key = ?', [key]);
    if (!existing) {
      await query(
        'INSERT INTO application_settings (id, setting_key, setting_value, category, description) VALUES (?, ?, ?, ?, ?)',
        [uuidv4(), key, JSON.stringify(value), category, description]
      );
    }
  }

  // 4. CMS Pages & Sections
  for (const [slug, title, seoTitle] of CMS_PAGES) {
    let page = await queryOne('SELECT id FROM cms_pages WHERE slug = ?', [slug]);
    if (!page) {
      const pageId = uuidv4();
      await query(
        'INSERT INTO cms_pages (id, slug, title, seo_title, is_published) VALUES (?, ?, ?, ?, 1)',
        [pageId, slug, title, seoTitle]
      );
      page = { id: pageId };
    }

    const sections = CMS_SECTIONS[slug] || [];
    for (const [sectionKey, secTitle, subtitle, content, sortOrder] of sections) {
      const existingSec = await queryOne(
        'SELECT id FROM cms_sections WHERE page_id = ? AND section_key = ?',
        [page.id, sectionKey]
      );
      if (!existingSec) {
        await query(
          `INSERT INTO cms_sections (id, page_id, section_key, title, subtitle, content, sort_order, is_visible)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
          [uuidv4(), page.id, sectionKey, secTitle, subtitle, JSON.stringify(content), sortOrder]
        );
      }
    }
  }

  // 5. Bootstrap Super Admin
  const userCountRow = await queryOne('SELECT COUNT(*) AS cnt FROM admin_users WHERE deleted_at IS NULL');
  if (!userCountRow || userCountRow.cnt === 0) {
    const hash = await bcrypt.hash(env.bootstrapAdmin.password, 12);
    await query(
      `INSERT INTO admin_users (id, role_id, full_name, email, password_hash, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [
        uuidv4(),
        roleIdByCode['super_admin'],
        env.bootstrapAdmin.name,
        env.bootstrapAdmin.email.toLowerCase(),
        hash,
      ]
    );
    console.log(`Bootstrapped super_admin: ${env.bootstrapAdmin.email}`);
  }

  console.log('Seed completed successfully.');
}

if (require.main === module) {
  seed()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seed };
