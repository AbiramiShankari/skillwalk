const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const { query, queryOne } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created, paginated, parseJsonField, slugify } = require('../utils/response');
const { recordAuditLog, triggerFrontendRevalidation } = require('../middleware/auth');
const { computePriceBreakdown } = require('../services/pricing.service');

function formatCourse(row) {
  if (!row) return null;
  return {
    ...row,
    certificate_available: Boolean(row.certificate_available),
    is_featured: Boolean(row.is_featured),
    learning_outcomes: parseJsonField(row.learning_outcomes, []),
    prerequisites: parseJsonField(row.prerequisites, []),
    installment_options: parseJsonField(row.installment_options, []),
  };
}

async function listPublicCategories(req, res, next) {
  try {
    const rows = await query(
      'SELECT * FROM course_categories WHERE deleted_at IS NULL AND is_active = 1 ORDER BY sort_order ASC, name ASC'
    );
    return ok(res, rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
  } catch (err) {
    next(err);
  }
}

async function listPublicCourses(req, res, next) {
  try {
    const {
      search = '',
      offering_type = '',
      audience = '',
      category_id = '',
      category_slug = '',
      learning_mode = '',
      level = '',
      featured = '',
      sort = 'newest',
      page = '1',
      per_page = '12',
    } = req.query;

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const perPage = Math.min(Math.max(parseInt(per_page, 10) || 12, 1), 100);
    const offset = (pageNum - 1) * perPage;

    const where = ["c.deleted_at IS NULL", "c.status = 'published'"];
    const params = [];

    if (search.trim()) {
      where.push('(c.name LIKE ? OR c.short_description LIKE ?)');
      params.push(`%${search.trim()}%`, `%${search.trim()}%`);
    }
    if (offering_type && offering_type !== 'all') {
      where.push('c.offering_type = ?');
      params.push(offering_type);
    }
    if (audience && audience !== 'all') {
      where.push("(c.target_audience = ? OR c.target_audience = 'all')");
      params.push(audience);
    }
    if (category_id) {
      where.push('c.category_id = ?');
      params.push(category_id);
    }
    if (category_slug) {
      where.push('cat.slug = ?');
      params.push(category_slug);
    }
    if (learning_mode) {
      where.push('c.learning_mode = ?');
      params.push(learning_mode);
    }
    if (level) {
      where.push('c.level = ?');
      params.push(level);
    }
    if (featured === 'true' || featured === '1') {
      where.push('c.is_featured = 1');
    }

    let orderBy = 'c.is_featured DESC, c.created_at DESC';
    if (sort === 'price_asc') orderBy = 'c.standard_price ASC';
    else if (sort === 'price_desc') orderBy = 'c.standard_price DESC';
    else if (sort === 'name_asc') orderBy = 'c.name ASC';

    const whereSql = where.join(' AND ');
    const countRow = await queryOne(
      `SELECT COUNT(*) AS total FROM courses c LEFT JOIN course_categories cat ON cat.id = c.category_id WHERE ${whereSql}`,
      params
    );
    const total = Number(countRow ? countRow.total : 0);

    const rows = await query(
      `SELECT c.*, cat.name AS category_name, cat.slug AS category_slug
       FROM courses c
       LEFT JOIN course_categories cat ON cat.id = c.category_id
       WHERE ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    const items = await Promise.all(
      rows.map(async (row) => {
        const formattedCourse = formatCourse(row);
        const upcomingBatches = await query(
          `SELECT * FROM batches
           WHERE course_id = ? AND deleted_at IS NULL AND status IN ('upcoming', 'registration_open', 'filling_fast', 'full')
           ORDER BY start_date ASC`,
          [row.id]
        );
        const formattedBatches = upcomingBatches.map((b) => ({
          batch: {
            ...b,
            days_of_week: parseJsonField(b.days_of_week, []),
            installment_options: parseJsonField(b.installment_options, []),
          },
          pricing: {
            currency: b.currency || formattedCourse.currency || 'INR',
            base_price: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
            discount_amount: Number(b.discount_amount || 0),
            discounted_price: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
            early_bird_applied: false,
            coupon_id: null,
            coupon_code: null,
            coupon_discount: 0,
            registration_fee: Number(b.registration_fee ?? formattedCourse.registration_fee ?? 0),
            tax_rate: Number(b.tax_rate ?? formattedCourse.tax_rate ?? 0),
            tax_amount: 0,
            final_payable: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
            installment_options: parseJsonField(b.installment_options, []),
          },
          trainers: [],
          schedules: [],
        }));
        const pricing = await computePriceBreakdown({
          course: formattedCourse,
          batch: formattedBatches[0]?.batch || null,
        });
        const totalAvailableSeats = formattedBatches.reduce(
          (sum, b) => sum + Number(b.batch.available_seats || 0),
          0
        );
        return {
          course: formattedCourse,
          category: row.category_id
            ? { id: row.category_id, name: row.category_name, slug: row.category_slug }
            : null,
          pricing,
          upcoming_batches: formattedBatches,
          total_available_seats: totalAvailableSeats,
        };
      })
    );

    return paginated(res, items, {
      page: pageNum,
      per_page: perPage,
      total,
    });
  } catch (err) {
    next(err);
  }
}

async function getPublicCourse(req, res, next) {
  try {
    const { id_or_slug } = req.params;
    const course = await queryOne(
      `SELECT c.*, cat.name AS category_name, cat.slug AS category_slug
       FROM courses c
       LEFT JOIN course_categories cat ON cat.id = c.category_id
       WHERE (c.id = ? OR c.slug = ?) AND c.deleted_at IS NULL AND c.status = 'published'`,
      [id_or_slug, id_or_slug]
    );
    if (!course) {
      throw AppError.notFound('Course not found');
    }

    const batches = await query(
      `SELECT * FROM batches
       WHERE course_id = ? AND deleted_at IS NULL AND status IN ('upcoming', 'registration_open', 'filling_fast', 'full')
       ORDER BY start_date ASC`,
      [course.id]
    );

    const modules = await query(
      `SELECT * FROM curriculum_modules
       WHERE course_id = ? AND deleted_at IS NULL AND is_published = 1
       ORDER BY sort_order ASC`,
      [course.id]
    );

    const formattedCurriculum = [];
    for (const mod of modules) {
      const { lessons: _unused, ...modData } = mod;
      modData.is_published = Boolean(mod.is_published);
      modData.learning_outcomes = parseJsonField(mod.learning_outcomes, []);
      const lessons = await query(
        `SELECT * FROM curriculum_lessons
         WHERE module_id = ? AND deleted_at IS NULL AND is_published = 1
         ORDER BY sort_order ASC`,
        [mod.id]
      );
      formattedCurriculum.push({
        module: modData,
        lessons: lessons.map((l) => ({
          ...l,
          is_published: Boolean(l.is_published),
          topics: parseJsonField(l.topics, []),
          learning_outcomes: parseJsonField(l.learning_outcomes, []),
        })),
      });
    }

    const formattedCourse = formatCourse(course);
    const formattedBatches = batches.map((b) => ({
      batch: {
        ...b,
        days_of_week: parseJsonField(b.days_of_week, []),
        installment_options: parseJsonField(b.installment_options, []),
      },
      pricing: {
        currency: b.currency || formattedCourse.currency || 'INR',
        base_price: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
        discount_amount: Number(b.discount_amount || 0),
        discounted_price: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
        early_bird_applied: false,
        coupon_id: null,
        coupon_code: null,
        coupon_discount: 0,
        registration_fee: Number(b.registration_fee ?? formattedCourse.registration_fee ?? 0),
        tax_rate: Number(b.tax_rate ?? formattedCourse.tax_rate ?? 0),
        tax_amount: 0,
        final_payable: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
        installment_options: parseJsonField(b.installment_options, []),
      },
      trainers: [],
      schedules: [],
    }));
    const pricing = await computePriceBreakdown({
      course: formattedCourse,
      batch: formattedBatches[0]?.batch || null,
    });

    const trainers = await query(
      `SELECT DISTINCT t.*
       FROM trainers t
       JOIN trainer_batches tb ON tb.trainer_id = t.id
       JOIN batches b ON b.id = tb.batch_id
       WHERE b.course_id = ? AND b.deleted_at IS NULL AND t.deleted_at IS NULL AND t.is_active = 1`,
      [course.id]
    );

    return ok(res, {
      course: formattedCourse,
      category: course.category_id
        ? { id: course.category_id, name: course.category_name, slug: course.category_slug }
        : null,
      pricing,
      batches: formattedBatches,
      curriculum: formattedCurriculum,
      trainers: trainers.map((t) => ({
        ...t,
        is_active: Boolean(t.is_active),
        expertise: parseJsonField(t.expertise, []),
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function adminListCourses(req, res, next) {
  try {
    const { search = '', status = '', page = '1', per_page = '20' } = req.query;
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const perPage = Math.min(Math.max(parseInt(per_page, 10) || 20, 1), 100);
    const offset = (pageNum - 1) * perPage;

    const where = ['c.deleted_at IS NULL'];
    const params = [];
    if (search.trim()) {
      where.push('(c.name LIKE ? OR c.slug LIKE ?)');
      params.push(`%${search.trim()}%`, `%${search.trim()}%`);
    }
    if (status) {
      where.push('c.status = ?');
      params.push(status);
    }

    const whereSql = where.join(' AND ');
    const countRow = await queryOne(`SELECT COUNT(*) AS total FROM courses c WHERE ${whereSql}`, params);
    const total = Number(countRow ? countRow.total : 0);

    const rows = await query(
      `SELECT c.*, cat.name AS category_name
       FROM courses c
       LEFT JOIN course_categories cat ON cat.id = c.category_id
       WHERE ${whereSql}
       ORDER BY c.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    const items = await Promise.all(
      rows.map(async (row) => {
        const formattedCourse = formatCourse(row);
        const upcomingBatches = await query(
          `SELECT * FROM batches
           WHERE course_id = ? AND deleted_at IS NULL AND status IN ('upcoming', 'registration_open', 'filling_fast', 'full')
           ORDER BY start_date ASC`,
          [row.id]
        );
        const formattedBatches = upcomingBatches.map((b) => ({
          batch: {
            ...b,
            days_of_week: parseJsonField(b.days_of_week, []),
            installment_options: parseJsonField(b.installment_options, []),
          },
          pricing: {
            currency: b.currency || formattedCourse.currency || 'INR',
            base_price: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
            discount_amount: Number(b.discount_amount || 0),
            discounted_price: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
            early_bird_applied: false,
            coupon_id: null,
            coupon_code: null,
            coupon_discount: 0,
            registration_fee: Number(b.registration_fee ?? formattedCourse.registration_fee ?? 0),
            tax_rate: Number(b.tax_rate ?? formattedCourse.tax_rate ?? 0),
            tax_amount: 0,
            final_payable: Number(b.batch_fee ?? formattedCourse.standard_price ?? 0),
            installment_options: parseJsonField(b.installment_options, []),
          },
          trainers: [],
          schedules: [],
        }));
        const pricing = await computePriceBreakdown({
          course: formattedCourse,
          batch: formattedBatches[0]?.batch || null,
        });
        const totalAvailableSeats = formattedBatches.reduce(
          (sum, b) => sum + Number(b.batch.available_seats || 0),
          0
        );
        return {
          course: formattedCourse,
          category: row.category_id
            ? { id: row.category_id, name: row.category_name, slug: row.category_slug }
            : null,
          pricing,
          upcoming_batches: formattedBatches,
          total_available_seats: totalAvailableSeats,
        };
      })
    );

    return paginated(res, items, {
      page: pageNum,
      per_page: perPage,
      total,
    });
  } catch (err) {
    next(err);
  }
}

async function adminGetCourse(req, res, next) {
  try {
    const row = await queryOne('SELECT * FROM courses WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!row) throw AppError.notFound('Course not found');
    return ok(res, formatCourse(row));
  } catch (err) {
    next(err);
  }
}

const upsertCourseSchema = z.object({
  category_id: z.string().nullable().optional(),
  offering_type: z.enum(['workshop', 'course', 'cohort', 'webinar']).default('course'),
  name: z.string().min(3),
  slug: z.string().nullable().optional(),
  short_description: z.string().min(10),
  full_description: z.string().min(20),
  target_audience: z.enum(['students', 'graduates', 'professionals', 'all']),
  level: z.enum(['beginner', 'intermediate', 'advanced', 'all_levels']),
  duration_label: z.string().min(2),
  duration_hours: z.coerce.number().min(0).default(0),
  learning_mode: z.enum(['online', 'offline', 'hybrid']),
  language: z.string().default('English'),
  thumbnail_url: z.string().nullable().optional(),
  banner_url: z.string().nullable().optional(),
  learning_outcomes: z.array(z.string()).default([]),
  prerequisites: z.array(z.string()).default([]),
  eligibility: z.string().nullable().optional(),
  certificate_available: z.boolean().default(true),
  is_featured: z.boolean().default(false),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  seo_title: z.string().nullable().optional(),
  seo_description: z.string().nullable().optional(),
  standard_price: z.coerce.number().min(0).default(0),
  discount_amount: z.coerce.number().min(0).default(0),
  discount_percentage: z.coerce.number().min(0).max(100).default(0),
  registration_fee: z.coerce.number().min(0).default(0),
  installment_options: z.array(z.any()).default([]),
  currency: z.string().default('INR'),
  tax_rate: z.coerce.number().min(0).max(100).default(0),
  offer_title: z.string().nullable().optional(),
  offer_valid_until: z.string().nullable().optional(),
});

async function adminCreateCourse(req, res, next) {
  try {
    const data = upsertCourseSchema.parse(req.body);
    const id = uuidv4();
    const slug = data.slug && data.slug.trim() ? slugify(data.slug) : slugify(data.name);

    await query(
      `INSERT INTO courses (
        id, category_id, offering_type, name, slug, short_description, full_description,
        target_audience, level, duration_label, duration_hours, learning_mode, language,
        thumbnail_url, banner_url, learning_outcomes, prerequisites, eligibility,
        certificate_available, is_featured, status, seo_title, seo_description,
        standard_price, discount_amount, discount_percentage, registration_fee,
        installment_options, currency, tax_rate, offer_title, offer_valid_until,
        published_at, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, data.category_id || null, data.offering_type, data.name, slug, data.short_description, data.full_description,
        data.target_audience, data.level, data.duration_label, data.duration_hours, data.learning_mode, data.language,
        data.thumbnail_url || null, data.banner_url || null, JSON.stringify(data.learning_outcomes), JSON.stringify(data.prerequisites), data.eligibility || null,
        data.certificate_available ? 1 : 0, data.is_featured ? 1 : 0, data.status, data.seo_title || null, data.seo_description || null,
        data.standard_price, data.discount_amount, data.discount_percentage, data.registration_fee,
        JSON.stringify(data.installment_options), data.currency, data.tax_rate, data.offer_title || null, data.offer_valid_until ? new Date(data.offer_valid_until) : null,
        data.status === 'published' ? new Date() : null, req.admin.id,
      ]
    );

    const row = await queryOne('SELECT * FROM courses WHERE id = ?', [id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'course.create',
      entityType: 'course',
      entityId: id,
      details: { name: data.name },
      req,
    });
    await triggerFrontendRevalidation(['courses']);
    return created(res, formatCourse(row));
  } catch (err) {
    next(err);
  }
}

async function adminUpdateCourse(req, res, next) {
  try {
    const existing = await queryOne('SELECT * FROM courses WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!existing) throw AppError.notFound('Course not found');

    const data = upsertCourseSchema.parse(req.body);
    const slug = data.slug && data.slug.trim() ? slugify(data.slug) : slugify(data.name);

    await query(
      `UPDATE courses SET
        category_id = ?, offering_type = ?, name = ?, slug = ?, short_description = ?, full_description = ?,
        target_audience = ?, level = ?, duration_label = ?, duration_hours = ?, learning_mode = ?, language = ?,
        thumbnail_url = ?, banner_url = ?, learning_outcomes = ?, prerequisites = ?, eligibility = ?,
        certificate_available = ?, is_featured = ?, status = ?, seo_title = ?, seo_description = ?,
        standard_price = ?, discount_amount = ?, discount_percentage = ?, registration_fee = ?,
        installment_options = ?, currency = ?, tax_rate = ?, offer_title = ?, offer_valid_until = ?,
        published_at = COALESCE(published_at, ?)
      WHERE id = ?`,
      [
        data.category_id || null, data.offering_type, data.name, slug, data.short_description, data.full_description,
        data.target_audience, data.level, data.duration_label, data.duration_hours, data.learning_mode, data.language,
        data.thumbnail_url || null, data.banner_url || null, JSON.stringify(data.learning_outcomes), JSON.stringify(data.prerequisites), data.eligibility || null,
        data.certificate_available ? 1 : 0, data.is_featured ? 1 : 0, data.status, data.seo_title || null, data.seo_description || null,
        data.standard_price, data.discount_amount, data.discount_percentage, data.registration_fee,
        JSON.stringify(data.installment_options), data.currency, data.tax_rate, data.offer_title || null, data.offer_valid_until ? new Date(data.offer_valid_until) : null,
        data.status === 'published' ? new Date() : null, req.params.id,
      ]
    );

    const row = await queryOne('SELECT * FROM courses WHERE id = ?', [req.params.id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'course.update',
      entityType: 'course',
      entityId: req.params.id,
      details: { name: data.name },
      req,
    });
    await triggerFrontendRevalidation(['courses']);
    return ok(res, formatCourse(row));
  } catch (err) {
    next(err);
  }
}

async function adminPublishCourse(req, res, next) {
  try {
    const { status } = z.object({ status: z.enum(['draft', 'published', 'archived']) }).parse(req.body);
    await query(
      'UPDATE courses SET status = ?, published_at = CASE WHEN ? = "published" AND published_at IS NULL THEN NOW(3) ELSE published_at END WHERE id = ? AND deleted_at IS NULL',
      [status, status, req.params.id]
    );
    const row = await queryOne('SELECT * FROM courses WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Course not found');
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'course.publish',
      entityType: 'course',
      entityId: req.params.id,
      details: { status },
      req,
    });
    await triggerFrontendRevalidation(['courses']);
    return ok(res, formatCourse(row));
  } catch (err) {
    next(err);
  }
}

async function adminDuplicateCourse(req, res, next) {
  try {
    const src = await queryOne('SELECT * FROM courses WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!src) throw AppError.notFound('Course not found');
    const id = uuidv4();
    const suffix = uuidv4().slice(0, 6);
    await query(
      `INSERT INTO courses (
        id, category_id, name, slug, short_description, full_description,
        target_audience, level, duration_label, duration_hours, learning_mode, language,
        thumbnail_url, banner_url, learning_outcomes, prerequisites, eligibility,
        certificate_available, is_featured, status, seo_title, seo_description,
        standard_price, discount_amount, discount_percentage, registration_fee,
        installment_options, currency, tax_rate, offer_title, offer_valid_until, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, src.category_id, `${src.name} (Copy)`, `${src.slug}-copy-${suffix}`, src.short_description, src.full_description,
        src.target_audience, src.level, src.duration_label, src.duration_hours, src.learning_mode, src.language,
        src.thumbnail_url, src.banner_url, JSON.stringify(parseJsonField(src.learning_outcomes, [])), JSON.stringify(parseJsonField(src.prerequisites, [])), src.eligibility,
        src.certificate_available, src.seo_title, src.seo_description,
        src.standard_price, src.discount_amount, src.discount_percentage, src.registration_fee,
        JSON.stringify(parseJsonField(src.installment_options, [])), src.currency, src.tax_rate, src.offer_title, src.offer_valid_until, req.admin.id,
      ]
    );
    const row = await queryOne('SELECT * FROM courses WHERE id = ?', [id]);
    return created(res, formatCourse(row));
  } catch (err) {
    next(err);
  }
}

async function adminDeleteCourse(req, res, next) {
  try {
    await query('UPDATE courses SET deleted_at = NOW(3) WHERE id = ?', [req.params.id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'course.delete',
      entityType: 'course',
      entityId: req.params.id,
      req,
    });
    await triggerFrontendRevalidation(['courses']);
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

async function adminListCategories(req, res, next) {
  try {
    const rows = await query('SELECT * FROM course_categories WHERE deleted_at IS NULL ORDER BY sort_order ASC, name ASC');
    return ok(res, rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
  } catch (err) {
    next(err);
  }
}

async function adminCreateCategory(req, res, next) {
  try {
    const { name, description = null, sort_order = 0 } = z.object({
      name: z.string().min(2),
      description: z.string().nullable().optional(),
      sort_order: z.coerce.number().default(0),
    }).parse(req.body);
    const id = uuidv4();
    const slug = slugify(name);
    await query(
      'INSERT INTO course_categories (id, name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?, 1)',
      [id, name.trim(), slug, description, sort_order]
    );
    const row = await queryOne('SELECT * FROM course_categories WHERE id = ?', [id]);
    return created(res, { ...row, is_active: Boolean(row.is_active) });
  } catch (err) {
    next(err);
  }
}

async function adminUpdateCategory(req, res, next) {
  try {
    const { name, description = null, sort_order = 0, is_active = true } = req.body;
    await query(
      'UPDATE course_categories SET name = ?, slug = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ? AND deleted_at IS NULL',
      [name, slugify(name), description, sort_order, is_active ? 1 : 0, req.params.id]
    );
    const row = await queryOne('SELECT * FROM course_categories WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Category not found');
    return ok(res, { ...row, is_active: Boolean(row.is_active) });
  } catch (err) {
    next(err);
  }
}

async function adminDeleteCategory(req, res, next) {
  try {
    await query('UPDATE course_categories SET deleted_at = NOW(3) WHERE id = ?', [req.params.id]);
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listPublicCategories,
  listPublicCourses,
  getPublicCourse,
  adminListCourses,
  adminGetCourse,
  adminCreateCourse,
  adminUpdateCourse,
  adminPublishCourse,
  adminDuplicateCourse,
  adminDeleteCourse,
  adminListCategories,
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory,
};
