const { v4: uuidv4 } = require('uuid');
const { query, queryOne, withTransaction } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created, parseJsonField } = require('../utils/response');

async function getCourseCurriculumData(courseId, publicOnly = false) {
  const modWhere = publicOnly
    ? 'course_id = ? AND deleted_at IS NULL AND is_published = 1'
    : 'course_id = ? AND deleted_at IS NULL';
  const modules = await query(`SELECT * FROM curriculum_modules WHERE ${modWhere} ORDER BY sort_order ASC`, [
    courseId,
  ]);
  for (const mod of modules) {
    mod.is_published = Boolean(mod.is_published);
    mod.learning_outcomes = parseJsonField(mod.learning_outcomes, []);
    const lesWhere = publicOnly
      ? 'module_id = ? AND deleted_at IS NULL AND is_published = 1'
      : 'module_id = ? AND deleted_at IS NULL';
    const lessons = await query(`SELECT * FROM curriculum_lessons WHERE ${lesWhere} ORDER BY sort_order ASC`, [
      mod.id,
    ]);
    mod.lessons = lessons.map((l) => ({
      ...l,
      is_published: Boolean(l.is_published),
      topics: parseJsonField(l.topics, []),
      learning_outcomes: parseJsonField(l.learning_outcomes, []),
    }));
  }
  return modules;
}

async function getPublicCourseCurriculum(req, res, next) {
  try {
    const modules = await getCourseCurriculumData(req.params.id, true);
    const formatted = modules.map(({ lessons, ...mod }) => ({ module: mod, lessons }));
    return ok(res, formatted);
  } catch (err) {
    next(err);
  }
}

async function adminGetCourseCurriculum(req, res, next) {
  try {
    const modules = await getCourseCurriculumData(req.params.course_id, false);
    const formatted = modules.map(({ lessons, ...mod }) => ({ module: mod, lessons }));
    return ok(res, formatted);
  } catch (err) {
    next(err);
  }
}

async function adminCreateModule(req, res, next) {
  try {
    const { course_id, title, description = null, duration_minutes = 0, sort_order = 0, is_published = true } = req.body;
    const id = uuidv4();
    await query(
      `INSERT INTO curriculum_modules (id, course_id, title, description, sort_order, duration_minutes, learning_outcomes, is_published)
       VALUES (?, ?, ?, ?, ?, ?, '[]', ?)`,
      [id, course_id, title, description, sort_order, duration_minutes, is_published ? 1 : 0]
    );
    const row = await queryOne('SELECT * FROM curriculum_modules WHERE id = ?', [id]);
    return created(res, { ...row, is_published: Boolean(row.is_published), lessons: [] });
  } catch (err) {
    next(err);
  }
}

async function adminUpdateModule(req, res, next) {
  try {
    const { title, description, duration_minutes, is_published } = req.body;
    await query(
      `UPDATE curriculum_modules SET
        title = COALESCE(?, title),
        description = COALESCE(?, description),
        duration_minutes = COALESCE(?, duration_minutes),
        is_published = COALESCE(?, is_published)
       WHERE id = ? AND deleted_at IS NULL`,
      [title ?? null, description ?? null, duration_minutes ?? null, is_published !== undefined ? (is_published ? 1 : 0) : null, req.params.id]
    );
    const row = await queryOne('SELECT * FROM curriculum_modules WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Module not found');
    return ok(res, { ...row, is_published: Boolean(row.is_published) });
  } catch (err) {
    next(err);
  }
}

async function adminDeleteModule(req, res, next) {
  try {
    await query('UPDATE curriculum_modules SET deleted_at = NOW(3) WHERE id = ?', [req.params.id]);
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

async function adminReorderModules(req, res, next) {
  try {
    const { items = [] } = req.body;
    await withTransaction(async (conn) => {
      for (const item of items) {
        await conn.execute('UPDATE curriculum_modules SET sort_order = ? WHERE id = ?', [item.sort_order, item.id]);
      }
    });
    return ok(res, { reordered: true });
  } catch (err) {
    next(err);
  }
}

async function adminCreateLesson(req, res, next) {
  try {
    const {
      module_id,
      chapter_title = null,
      title,
      description = null,
      topics = [],
      duration_minutes = 0,
      sort_order = 0,
      supporting_document_url = null,
      supporting_document_name = null,
      is_published = true,
    } = req.body;
    const id = uuidv4();
    await query(
      `INSERT INTO curriculum_lessons (
        id, module_id, chapter_title, title, description, topics, learning_outcomes,
        duration_minutes, sort_order, supporting_document_url, supporting_document_name, is_published
      ) VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)`,
      [
        id, module_id, chapter_title, title, description, JSON.stringify(topics),
        duration_minutes, sort_order, supporting_document_url, supporting_document_name, is_published ? 1 : 0,
      ]
    );
    const row = await queryOne('SELECT * FROM curriculum_lessons WHERE id = ?', [id]);
    return created(res, { ...row, is_published: Boolean(row.is_published), topics: parseJsonField(row.topics, []) });
  } catch (err) {
    next(err);
  }
}

async function adminUpdateLesson(req, res, next) {
  try {
    const { chapter_title, title, description, topics, duration_minutes, supporting_document_url, supporting_document_name, is_published } = req.body;
    await query(
      `UPDATE curriculum_lessons SET
        chapter_title = COALESCE(?, chapter_title),
        title = COALESCE(?, title),
        description = COALESCE(?, description),
        topics = COALESCE(?, topics),
        duration_minutes = COALESCE(?, duration_minutes),
        supporting_document_url = COALESCE(?, supporting_document_url),
        supporting_document_name = COALESCE(?, supporting_document_name),
        is_published = COALESCE(?, is_published)
       WHERE id = ? AND deleted_at IS NULL`,
      [
        chapter_title ?? null, title ?? null, description ?? null,
        topics ? JSON.stringify(topics) : null, duration_minutes ?? null,
        supporting_document_url ?? null, supporting_document_name ?? null,
        is_published !== undefined ? (is_published ? 1 : 0) : null, req.params.id,
      ]
    );
    const row = await queryOne('SELECT * FROM curriculum_lessons WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Lesson not found');
    return ok(res, { ...row, is_published: Boolean(row.is_published), topics: parseJsonField(row.topics, []) });
  } catch (err) {
    next(err);
  }
}

async function adminDeleteLesson(req, res, next) {
  try {
    await query('UPDATE curriculum_lessons SET deleted_at = NOW(3) WHERE id = ?', [req.params.id]);
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

async function adminReorderLessons(req, res, next) {
  try {
    const { items = [] } = req.body;
    await withTransaction(async (conn) => {
      for (const item of items) {
        await conn.execute('UPDATE curriculum_lessons SET sort_order = ? WHERE id = ?', [item.sort_order, item.id]);
      }
    });
    return ok(res, { reordered: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getPublicCourseCurriculum,
  adminGetCourseCurriculum,
  adminCreateModule,
  adminUpdateModule,
  adminDeleteModule,
  adminReorderModules,
  adminCreateLesson,
  adminUpdateLesson,
  adminDeleteLesson,
  adminReorderLessons,
};
