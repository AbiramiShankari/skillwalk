const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const { query, queryOne, withTransaction } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created, paginated } = require('../utils/response');
const { recordAuditLog } = require('../middleware/auth');

const enquirySchema = z.object({
  student_name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().regex(/^\d{10}$/, 'Phone number must be exactly 10 digits'),
  audience_type: z.enum(['students', 'graduates', 'professionals', 'other']).default('students'),
  interested_course_id: z.string().nullable().optional(),
  preferred_batch_id: z.string().nullable().optional(),
  message: z.string().max(1500).nullable().optional(),
  source: z.string().default('website'),
});

async function createPublicEnquiry(req, res, next) {
  try {
    const data = enquirySchema.parse(req.body);
    const id = uuidv4();
    await query(
      `INSERT INTO enquiries (
        id, student_name, email, phone, audience_type, interested_course_id, preferred_batch_id, message, source, lead_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')`,
      [
        id,
        data.student_name,
        data.email.toLowerCase(),
        data.phone,
        data.audience_type,
        data.interested_course_id || null,
        data.preferred_batch_id || null,
        data.message || null,
        data.source,
      ]
    );
    const row = await queryOne('SELECT * FROM enquiries WHERE id = ?', [id]);
    return created(res, row);
  } catch (err) {
    next(err);
  }
}

async function adminListEnquiries(req, res, next) {
  try {
    const { search = '', lead_status = '' } = req.query;
    const where = ['e.deleted_at IS NULL'];
    const params = [];
    if (search.trim()) {
      where.push('(e.student_name LIKE ? OR e.email LIKE ? OR e.phone LIKE ?)');
      params.push(`%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`);
    }
    if (lead_status) {
      where.push('e.lead_status = ?');
      params.push(lead_status);
    }

    const rows = await query(
      `SELECT e.*, c.name AS course_name, b.batch_code
       FROM enquiries e
       LEFT JOIN courses c ON c.id = e.interested_course_id
       LEFT JOIN batches b ON b.id = e.preferred_batch_id
       WHERE ${where.join(' AND ')}
       ORDER BY e.created_at DESC`,
      params
    );

    for (const row of rows) {
      row.notes = await query(
        `SELECT n.*, u.full_name AS admin_name
         FROM enquiry_notes n
         LEFT JOIN admin_users u ON u.id = n.admin_user_id
         WHERE n.enquiry_id = ?
         ORDER BY n.created_at DESC`,
        [row.id]
      );
    }

    const items = rows.map((row) => {
      const { notes, course_name, batch_code, ...enquiry } = row;
      return {
        enquiry,
        notes: notes || [],
        course_name: course_name || null,
        batch_code: batch_code || null,
      };
    });

    return paginated(res, items, { page: 1, per_page: items.length || 20, total: items.length });
  } catch (err) {
    next(err);
  }
}

async function adminUpdateEnquiry(req, res, next) {
  try {
    const { lead_status, follow_up_date, assigned_admin_id } = req.body;
    await query(
      `UPDATE enquiries SET
        lead_status = COALESCE(?, lead_status),
        follow_up_date = COALESCE(?, follow_up_date),
        assigned_admin_id = COALESCE(?, assigned_admin_id)
       WHERE id = ? AND deleted_at IS NULL`,
      [
        lead_status ?? null,
        follow_up_date ? new Date(follow_up_date) : null,
        assigned_admin_id ?? null,
        req.params.id,
      ]
    );
    const row = await queryOne('SELECT * FROM enquiries WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Enquiry not found');
    return ok(res, row);
  } catch (err) {
    next(err);
  }
}

async function adminAddEnquiryNote(req, res, next) {
  try {
    const { note } = z.object({ note: z.string().min(1) }).parse(req.body);
    const id = uuidv4();
    await query(
      'INSERT INTO enquiry_notes (id, enquiry_id, admin_user_id, note) VALUES (?, ?, ?, ?)',
      [id, req.params.id, req.admin.id, note.trim()]
    );
    const row = await queryOne('SELECT * FROM enquiry_notes WHERE id = ?', [id]);
    return created(res, row);
  } catch (err) {
    next(err);
  }
}

async function adminConvertEnquiryToStudent(req, res, next) {
  try {
    const student = await withTransaction(async (conn) => {
      const [enqRows] = await conn.execute(
        'SELECT * FROM enquiries WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
        [req.params.id]
      );
      const enq = enqRows[0];
      if (!enq) throw AppError.notFound('Enquiry not found');

      const [existing] = await conn.execute(
        'SELECT * FROM students WHERE LOWER(email) = ? AND deleted_at IS NULL',
        [enq.email.toLowerCase()]
      );

      let studentId;
      if (existing.length > 0) {
        studentId = existing[0].id;
      } else {
        studentId = uuidv4();
        const studentCode = `SW-${uuidv4().slice(0, 8).toUpperCase()}`;
        const audience = ['students', 'graduates', 'professionals'].includes(enq.audience_type)
          ? enq.audience_type
          : 'students';
        await conn.execute(
          `INSERT INTO students (id, student_code, full_name, email, phone, audience_type, status)
           VALUES (?, ?, ?, ?, ?, ?, 'active')`,
          [studentId, studentCode, enq.student_name, enq.email.toLowerCase(), enq.phone, audience]
        );
      }

      await conn.execute(
        "UPDATE enquiries SET lead_status = 'converted', converted_student_id = ? WHERE id = ?",
        [studentId, enq.id]
      );

      const [sRows] = await conn.execute('SELECT * FROM students WHERE id = ?', [studentId]);
      return sRows[0];
    });

    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'enquiry.convert',
      entityType: 'enquiry',
      entityId: req.params.id,
      details: { student_id: student.id },
      req,
    });
    return ok(res, student);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createPublicEnquiry,
  adminListEnquiries,
  adminUpdateEnquiry,
  adminAddEnquiryNote,
  adminConvertEnquiryToStudent,
};
