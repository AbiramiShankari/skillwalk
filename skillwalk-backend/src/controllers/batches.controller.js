const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const { query, queryOne, withTransaction } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created, paginated, parseJsonField } = require('../utils/response');
const { recordAuditLog, triggerFrontendRevalidation } = require('../middleware/auth');

function formatBatch(row) {
  if (!row) return null;
  return {
    ...row,
    days_of_week: parseJsonField(row.days_of_week, []),
    installment_options: parseJsonField(row.installment_options, []),
  };
}

async function listUpcomingBatches(req, res, next) {
  try {
    const rows = await query(
      `SELECT b.*, c.name AS course_name, c.slug AS course_slug
       FROM batches b
       JOIN courses c ON c.id = b.course_id
       WHERE b.deleted_at IS NULL AND c.deleted_at IS NULL AND c.status = 'published'
         AND b.status IN ('upcoming', 'registration_open', 'filling_fast', 'full')
       ORDER BY b.start_date ASC
       LIMIT 12`
    );
    return ok(res, rows.map(formatBatch));
  } catch (err) {
    next(err);
  }
}

async function listPublicCourseBatches(req, res, next) {
  try {
    const rows = await query(
      `SELECT * FROM batches
       WHERE course_id = ? AND deleted_at IS NULL AND status IN ('upcoming', 'registration_open', 'filling_fast', 'full')
       ORDER BY start_date ASC`,
      [req.params.id]
    );
    const items = rows.map((b) => ({
      batch: formatBatch(b),
      course_name: b.course_name,
      pricing: {
        currency: b.currency || 'INR',
        base_price: Number(b.batch_fee ?? 0),
        discount_amount: Number(b.discount_amount || 0),
        discounted_price: Number(b.batch_fee ?? 0),
        early_bird_applied: false,
        coupon_id: null,
        coupon_code: null,
        coupon_discount: 0,
        registration_fee: Number(b.registration_fee ?? 0),
        tax_rate: Number(b.tax_rate ?? 0),
        tax_amount: 0,
        final_payable: Number(b.batch_fee ?? 0),
        installment_options: [],
      },
      trainers: [],
      schedules: [],
    }));
    return paginated(res, items, { page: 1, per_page: items.length || 20, total: items.length });
  } catch (err) {
    next(err);
  }
}

async function adminListBatches(req, res, next) {
  try {
    const { search = '', status = '', course_id = '' } = req.query;
    const where = ['b.deleted_at IS NULL'];
    const params = [];
    if (search.trim()) {
      where.push('(b.name LIKE ? OR b.batch_code LIKE ?)');
      params.push(`%${search.trim()}%`, `%${search.trim()}%`);
    }
    if (status) {
      where.push('b.status = ?');
      params.push(status);
    }
    if (course_id) {
      where.push('b.course_id = ?');
      params.push(course_id);
    }
    const rows = await query(
      `SELECT b.*, c.name AS course_name
       FROM batches b
       JOIN courses c ON c.id = b.course_id
       WHERE ${where.join(' AND ')}
       ORDER BY b.start_date DESC`,
      params
    );
    const items = rows.map((b) => ({
      batch: formatBatch(b),
      course_name: b.course_name,
      pricing: {
        currency: b.currency || 'INR',
        base_price: Number(b.batch_fee ?? 0),
        discount_amount: Number(b.discount_amount || 0),
        discounted_price: Number(b.batch_fee ?? 0),
        early_bird_applied: false,
        coupon_id: null,
        coupon_code: null,
        coupon_discount: 0,
        registration_fee: Number(b.registration_fee ?? 0),
        tax_rate: Number(b.tax_rate ?? 0),
        tax_amount: 0,
        final_payable: Number(b.batch_fee ?? 0),
        installment_options: [],
      },
      trainers: [],
      schedules: [],
    }));
    return paginated(res, items, { page: 1, per_page: items.length || 20, total: items.length });
  } catch (err) {
    next(err);
  }
}

async function adminGetBatch(req, res, next) {
  try {
    const batch = await queryOne('SELECT * FROM batches WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!batch) throw AppError.notFound('Batch not found');
    const trainers = await query('SELECT trainer_id, role FROM trainer_batches WHERE batch_id = ?', [batch.id]);
    const schedules = await query('SELECT * FROM batch_schedules WHERE batch_id = ?', [batch.id]);
    return ok(res, {
      ...formatBatch(batch),
      trainer_ids: trainers.map((t) => t.trainer_id),
      trainers,
      schedules,
    });
  } catch (err) {
    next(err);
  }
}

const upsertBatchSchema = z.object({
  course_id: z.string().min(1),
  name: z.string().min(2),
  batch_code: z.string().min(2),
  start_date: z.string().min(1),
  end_date: z.string().min(1),
  registration_open_date: z.string().nullable().optional(),
  registration_close_date: z.string().nullable().optional(),
  class_start_time: z.string().min(1),
  class_end_time: z.string().min(1),
  timezone: z.string().default('Asia/Kolkata'),
  days_of_week: z.array(z.string()).default([]),
  duration_label: z.string().min(2),
  learning_mode: z.enum(['online', 'offline', 'hybrid']),
  venue_details: z.string().nullable().optional(),
  meeting_url: z.string().nullable().optional(),
  max_capacity: z.coerce.number().min(1).max(5000),
  status: z.enum(['draft', 'upcoming', 'registration_open', 'filling_fast', 'full', 'ongoing', 'completed', 'cancelled']).default('draft'),
  registration_status: z.enum(['not_opened', 'open', 'closing_soon', 'closed']).default('not_opened'),
  batch_fee: z.coerce.number().nullable().optional(),
  discount_amount: z.coerce.number().min(0).default(0),
  discount_percentage: z.coerce.number().min(0).max(100).default(0),
  early_bird_price: z.coerce.number().nullable().optional(),
  early_bird_valid_until: z.string().nullable().optional(),
  registration_fee: z.coerce.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  tax_rate: z.coerce.number().nullable().optional(),
  offer_title: z.string().nullable().optional(),
  trainer_ids: z.array(z.string()).optional(),
});

async function adminCreateBatch(req, res, next) {
  try {
    const data = upsertBatchSchema.parse(req.body);
    const id = uuidv4();

    await withTransaction(async (conn) => {
      await conn.execute(
        `INSERT INTO batches (
          id, course_id, name, batch_code, start_date, end_date,
          registration_open_date, registration_close_date, class_start_time, class_end_time,
          timezone, days_of_week, duration_label, learning_mode, venue_details, meeting_url,
          max_capacity, available_seats, status, registration_status, batch_fee,
          discount_amount, discount_percentage, early_bird_price, early_bird_valid_until,
          registration_fee, currency, tax_rate, offer_title, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, data.course_id, data.name, data.batch_code.toUpperCase(), data.start_date, data.end_date,
          data.registration_open_date || null, data.registration_close_date || null, data.class_start_time, data.class_end_time,
          data.timezone, JSON.stringify(data.days_of_week), data.duration_label, data.learning_mode, data.venue_details || null, data.meeting_url || null,
          data.max_capacity, data.max_capacity, data.status, data.registration_status, data.batch_fee ?? null,
          data.discount_amount, data.discount_percentage, data.early_bird_price ?? null, data.early_bird_valid_until ? new Date(data.early_bird_valid_until) : null,
          data.registration_fee ?? null, data.currency || null, data.tax_rate ?? null, data.offer_title || null, req.admin.id,
        ]
      );

      if (data.trainer_ids && data.trainer_ids.length > 0) {
        for (const tId of data.trainer_ids) {
          await conn.execute(
            "INSERT INTO trainer_batches (id, trainer_id, batch_id, role) VALUES (?, ?, ?, 'lead')",
            [uuidv4(), tId, id]
          );
        }
      }
    });

    const row = await queryOne('SELECT * FROM batches WHERE id = ?', [id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'batch.create',
      entityType: 'batch',
      entityId: id,
      details: { batch_code: data.batch_code },
      req,
    });
    await triggerFrontendRevalidation(['courses']);
    return created(res, formatBatch(row));
  } catch (err) {
    next(err);
  }
}

async function adminUpdateBatch(req, res, next) {
  try {
    const existing = await queryOne('SELECT * FROM batches WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!existing) throw AppError.notFound('Batch not found');

    const data = upsertBatchSchema.parse(req.body);
    await withTransaction(async (conn) => {
      await conn.execute(
        `UPDATE batches SET
          course_id = ?, name = ?, batch_code = ?, start_date = ?, end_date = ?,
          registration_open_date = ?, registration_close_date = ?, class_start_time = ?, class_end_time = ?,
          timezone = ?, days_of_week = ?, duration_label = ?, learning_mode = ?, venue_details = ?, meeting_url = ?,
          max_capacity = ?, status = ?, registration_status = ?, batch_fee = ?,
          discount_amount = ?, discount_percentage = ?, early_bird_price = ?, early_bird_valid_until = ?,
          registration_fee = ?, currency = ?, tax_rate = ?, offer_title = ?
        WHERE id = ?`,
        [
          data.course_id, data.name, data.batch_code.toUpperCase(), data.start_date, data.end_date,
          data.registration_open_date || null, data.registration_close_date || null, data.class_start_time, data.class_end_time,
          data.timezone, JSON.stringify(data.days_of_week), data.duration_label, data.learning_mode, data.venue_details || null, data.meeting_url || null,
          data.max_capacity, data.status, data.registration_status, data.batch_fee ?? null,
          data.discount_amount, data.discount_percentage, data.early_bird_price ?? null, data.early_bird_valid_until ? new Date(data.early_bird_valid_until) : null,
          data.registration_fee ?? null, data.currency || null, data.tax_rate ?? null, data.offer_title || null, req.params.id,
        ]
      );

      if (data.trainer_ids !== undefined) {
        await conn.execute('DELETE FROM trainer_batches WHERE batch_id = ?', [req.params.id]);
        for (const tId of data.trainer_ids) {
          await conn.execute(
            "INSERT INTO trainer_batches (id, trainer_id, batch_id, role) VALUES (?, ?, ?, 'lead')",
            [uuidv4(), tId, req.params.id]
          );
        }
      }
    });

    const row = await queryOne('SELECT * FROM batches WHERE id = ?', [req.params.id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'batch.update',
      entityType: 'batch',
      entityId: req.params.id,
      req,
    });
    await triggerFrontendRevalidation(['courses']);
    return ok(res, formatBatch(row));
  } catch (err) {
    next(err);
  }
}

async function adminDeleteBatch(req, res, next) {
  try {
    await query('UPDATE batches SET deleted_at = NOW(3) WHERE id = ?', [req.params.id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'batch.delete',
      entityType: 'batch',
      entityId: req.params.id,
      req,
    });
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

async function adminUpdateBatchStatus(req, res, next) {
  try {
    const { status, registration_status } = req.body;
    await query(
      'UPDATE batches SET status = COALESCE(?, status), registration_status = COALESCE(?, registration_status) WHERE id = ? AND deleted_at IS NULL',
      [status || null, registration_status || null, req.params.id]
    );
    const row = await queryOne('SELECT * FROM batches WHERE id = ?', [req.params.id]);
    return ok(res, formatBatch(row));
  } catch (err) {
    next(err);
  }
}

async function adminAddBatchSchedule(req, res, next) {
  try {
    const { day_of_week, start_time, end_time, session_title = null, venue_or_link = null } = req.body;
    const id = uuidv4();
    await query(
      'INSERT INTO batch_schedules (id, batch_id, day_of_week, start_time, end_time, session_title, venue_or_link) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, req.params.id, day_of_week, start_time, end_time, session_title, venue_or_link]
    );
    const row = await queryOne('SELECT * FROM batch_schedules WHERE id = ?', [id]);
    return created(res, row);
  } catch (err) {
    next(err);
  }
}

async function adminDeleteBatchSchedule(req, res, next) {
  try {
    await query('DELETE FROM batch_schedules WHERE id = ? AND batch_id = ?', [
      req.params.schedule_id,
      req.params.batch_id,
    ]);
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

async function adminAssignBatchTrainers(req, res, next) {
  try {
    const { trainer_ids = [] } = req.body;
    await withTransaction(async (conn) => {
      await conn.execute('DELETE FROM trainer_batches WHERE batch_id = ?', [req.params.id]);
      for (const tId of trainer_ids) {
        await conn.execute(
          "INSERT INTO trainer_batches (id, trainer_id, batch_id, role) VALUES (?, ?, ?, 'lead')",
          [uuidv4(), tId, req.params.id]
        );
      }
    });
    return ok(res, { assigned: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listUpcomingBatches,
  listPublicCourseBatches,
  adminListBatches,
  adminGetBatch,
  adminCreateBatch,
  adminUpdateBatch,
  adminDeleteBatch,
  adminUpdateBatchStatus,
  adminAddBatchSchedule,
  adminDeleteBatchSchedule,
  adminAssignBatchTrainers,
};
