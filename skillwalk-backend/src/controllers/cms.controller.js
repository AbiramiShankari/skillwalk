const { v4: uuidv4 } = require('uuid');
const { query, queryOne } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created, parseJsonField } = require('../utils/response');
const { recordAuditLog, triggerFrontendRevalidation } = require('../middleware/auth');

function formatSection(s) {
  return {
    ...s,
    is_visible: Boolean(s.is_visible),
    content: parseJsonField(s.content, {}),
  };
}

async function getPublicCmsPage(req, res, next) {
  try {
    const page = await queryOne(
      'SELECT * FROM cms_pages WHERE slug = ? AND is_published = 1',
      [req.params.slug]
    );
    if (!page) throw AppError.notFound('CMS page not found');
    const sections = await query(
      'SELECT * FROM cms_sections WHERE page_id = ? AND is_visible = 1 ORDER BY sort_order ASC',
      [page.id]
    );
    return ok(res, {
      ...page,
      is_published: Boolean(page.is_published),
      sections: sections.map(formatSection),
    });
  } catch (err) {
    next(err);
  }
}

async function listPublicTestimonials(req, res, next) {
  try {
    const rows = await query(
      'SELECT * FROM testimonials WHERE deleted_at IS NULL AND is_published = 1 ORDER BY sort_order ASC, created_at DESC'
    );
    return ok(res, rows.map((r) => ({ ...r, is_featured: Boolean(r.is_featured), is_published: Boolean(r.is_published) })));
  } catch (err) {
    next(err);
  }
}

async function adminListCmsPages(req, res, next) {
  try {
    const pages = await query('SELECT * FROM cms_pages ORDER BY slug ASC');
    const result = [];
    for (const p of pages) {
      p.is_published = Boolean(p.is_published);
      const secs = await query('SELECT * FROM cms_sections WHERE page_id = ? ORDER BY sort_order ASC', [p.id]);
      result.push({
        page: p,
        sections: secs.map(formatSection),
      });
    }
    return ok(res, result);
  } catch (err) {
    next(err);
  }
}

async function adminUpdateCmsSection(req, res, next) {
  try {
    const { title = null, subtitle = null, content = {}, is_visible = true } = req.body;
    await query(
      `UPDATE cms_sections SET title = ?, subtitle = ?, content = ?, is_visible = ?, updated_by = ? WHERE id = ?`,
      [title, subtitle, JSON.stringify(content), is_visible ? 1 : 0, req.admin.id, req.params.id]
    );
    const row = await queryOne('SELECT * FROM cms_sections WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('CMS section not found');
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'cms.section_update',
      entityType: 'cms_section',
      entityId: req.params.id,
      req,
    });
    await triggerFrontendRevalidation(['cms']);
    return ok(res, formatSection(row));
  } catch (err) {
    next(err);
  }
}

async function adminListTestimonials(req, res, next) {
  try {
    const rows = await query('SELECT * FROM testimonials WHERE deleted_at IS NULL ORDER BY created_at DESC');
    return ok(res, rows.map((r) => ({ ...r, is_featured: Boolean(r.is_featured), is_published: Boolean(r.is_published) })));
  } catch (err) {
    next(err);
  }
}

async function adminCreateTestimonial(req, res, next) {
  try {
    const {
      author_name,
      author_role,
      author_organization = null,
      audience_type = 'students',
      course_id = null,
      quote,
      rating = 5,
      photo_url = null,
      is_featured = false,
      is_published = true,
    } = req.body;
    const id = uuidv4();
    await query(
      `INSERT INTO testimonials (
        id, author_name, author_role, author_organization, audience_type, course_id, quote, rating, photo_url, is_featured, is_published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, author_name, author_role, author_organization, audience_type, course_id, quote, rating, photo_url, is_featured ? 1 : 0, is_published ? 1 : 0]
    );
    const row = await queryOne('SELECT * FROM testimonials WHERE id = ?', [id]);
    return created(res, { ...row, is_featured: Boolean(row.is_featured), is_published: Boolean(row.is_published) });
  } catch (err) {
    next(err);
  }
}

async function adminUpdateTestimonial(req, res, next) {
  try {
    const { is_published, is_featured, quote, rating } = req.body;
    await query(
      `UPDATE testimonials SET
        is_published = COALESCE(?, is_published),
        is_featured = COALESCE(?, is_featured),
        quote = COALESCE(?, quote),
        rating = COALESCE(?, rating)
       WHERE id = ? AND deleted_at IS NULL`,
      [
        is_published !== undefined ? (is_published ? 1 : 0) : null,
        is_featured !== undefined ? (is_featured ? 1 : 0) : null,
        quote ?? null,
        rating ?? null,
        req.params.id,
      ]
    );
    const row = await queryOne('SELECT * FROM testimonials WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Testimonial not found');
    return ok(res, { ...row, is_featured: Boolean(row.is_featured), is_published: Boolean(row.is_published) });
  } catch (err) {
    next(err);
  }
}

async function adminDeleteTestimonial(req, res, next) {
  try {
    await query('UPDATE testimonials SET deleted_at = NOW(3) WHERE id = ?', [req.params.id]);
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getPublicCmsPage,
  listPublicTestimonials,
  adminListCmsPages,
  adminUpdateCmsSection,
  adminListTestimonials,
  adminCreateTestimonial,
  adminUpdateTestimonial,
  adminDeleteTestimonial,
};
