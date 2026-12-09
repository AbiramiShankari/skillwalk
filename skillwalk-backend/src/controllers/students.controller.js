const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const { query, queryOne, withTransaction } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created, paginated } = require('../utils/response');
const { computePriceBreakdown, roundMoney } = require('../services/pricing.service');
const { createEnrolmentTransactional, recalculateBatchSeatsTx } = require('../services/enrolment.service');
const { recordAuditLog } = require('../middleware/auth');

async function previewPricing(req, res, next) {
  try {
    const { course_id, batch_id = null, coupon_code = null } = req.body;
    const course = await queryOne('SELECT * FROM courses WHERE id = ? AND deleted_at IS NULL', [course_id]);
    if (!course) throw AppError.notFound('Course not found');

    let batch = null;
    if (batch_id) {
      batch = await queryOne('SELECT * FROM batches WHERE id = ? AND deleted_at IS NULL', [batch_id]);
    }
    const breakdown = await computePriceBreakdown({ course, batch, couponCode: coupon_code });
    return ok(res, breakdown);
  } catch (err) {
    next(err);
  }
}

const publicEnrolmentSchema = z.object({
  full_name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().regex(/^\d{10}$/, 'Phone number must be exactly 10 digits'),
  audience_type: z.enum(['students', 'graduates', 'professionals']),
  city: z.string().nullable().optional(),
  organization_or_college: z.string().nullable().optional(),
  batch_id: z.string().min(1),
  coupon_code: z.string().nullable().optional(),
  payment_plan: z.enum(['full', 'installment']).default('full'),
  notes: z.string().nullable().optional(),
});

async function createPublicEnrolment(req, res, next) {
  try {
    const data = publicEnrolmentSchema.parse(req.body);
    const result = await createEnrolmentTransactional({
      fullName: data.full_name,
      email: data.email,
      phone: data.phone,
      audienceType: data.audience_type,
      city: data.city || null,
      organizationOrCollege: data.organization_or_college || null,
      batchId: data.batch_id,
      couponCode: data.coupon_code || null,
      paymentPlan: data.payment_plan,
      notes: data.notes || null,
    });
    return created(res, result);
  } catch (err) {
    next(err);
  }
}

async function adminListStudents(req, res, next) {
  try {
    const { search = '', status = '', page = '1', per_page = '20' } = req.query;
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const perPage = Math.min(Math.max(parseInt(per_page, 10) || 20, 1), 100);
    const offset = (pageNum - 1) * perPage;

    const where = ['s.deleted_at IS NULL'];
    const params = [];
    if (search.trim()) {
      where.push('(s.full_name LIKE ? OR s.email LIKE ? OR s.student_code LIKE ?)');
      params.push(`%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`);
    }
    if (status) {
      where.push('s.status = ?');
      params.push(status);
    }

    const whereSql = where.join(' AND ');
    const countRow = await queryOne(`SELECT COUNT(*) AS total FROM students s WHERE ${whereSql}`, params);
    const total = Number(countRow ? countRow.total : 0);

    const rows = await query(
      `SELECT s.*,
        (SELECT COUNT(*) FROM enrolments e WHERE e.student_id = s.id AND e.deleted_at IS NULL) AS enrolment_count
       FROM students s
       WHERE ${whereSql}
       ORDER BY s.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    return paginated(res, rows, { page: pageNum, per_page: perPage, total });
  } catch (err) {
    next(err);
  }
}

async function adminGetStudent(req, res, next) {
  try {
    const student = await queryOne('SELECT * FROM students WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!student) throw AppError.notFound('Student not found');
    const enrolments = await query(
      `SELECT e.*, c.name AS course_name, b.name AS batch_name, b.batch_code
       FROM enrolments e
       JOIN courses c ON c.id = e.course_id
       JOIN batches b ON b.id = e.batch_id
       WHERE e.student_id = ? AND e.deleted_at IS NULL
       ORDER BY e.enrolled_at DESC`,
      [student.id]
    );
    const payments = await query(
      'SELECT * FROM payments WHERE student_id = ? ORDER BY paid_at DESC',
      [student.id]
    );
    return ok(res, { student, enrolments, payments });
  } catch (err) {
    next(err);
  }
}

async function adminCreateStudent(req, res, next) {
  try {
    const { full_name, email, phone, audience_type, city = null, organization_or_college = null } = req.body;
    const id = uuidv4();
    const studentCode = `SW-${uuidv4().slice(0, 8).toUpperCase()}`;
    await query(
      `INSERT INTO students (id, student_code, full_name, email, phone, audience_type, city, organization_or_college, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [id, studentCode, full_name, email.toLowerCase(), phone, audience_type, city, organization_or_college]
    );
    const row = await queryOne('SELECT * FROM students WHERE id = ?', [id]);
    return created(res, row);
  } catch (err) {
    next(err);
  }
}

async function adminUpdateStudent(req, res, next) {
  try {
    const { full_name, phone, audience_type, city, organization_or_college, status, internal_notes } = req.body;
    await query(
      `UPDATE students SET
        full_name = COALESCE(?, full_name),
        phone = COALESCE(?, phone),
        audience_type = COALESCE(?, audience_type),
        city = COALESCE(?, city),
        organization_or_college = COALESCE(?, organization_or_college),
        status = COALESCE(?, status),
        internal_notes = COALESCE(?, internal_notes)
       WHERE id = ? AND deleted_at IS NULL`,
      [full_name ?? null, phone ?? null, audience_type ?? null, city ?? null, organization_or_college ?? null, status ?? null, internal_notes ?? null, req.params.id]
    );
    const row = await queryOne('SELECT * FROM students WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Student not found');
    return ok(res, row);
  } catch (err) {
    next(err);
  }
}

async function adminListEnrolments(req, res, next) {
  try {
    const rows = await query(
      `SELECT e.*, s.full_name AS student_name, s.email AS student_email, c.name AS course_name, b.batch_code
       FROM enrolments e
       JOIN students s ON s.id = e.student_id
       JOIN courses c ON c.id = e.course_id
       JOIN batches b ON b.id = e.batch_id
       WHERE e.deleted_at IS NULL
       ORDER BY e.enrolled_at DESC`
    );
    return paginated(res, rows, { page: 1, per_page: rows.length || 20, total: rows.length });
  } catch (err) {
    next(err);
  }
}

async function adminCreateEnrolment(req, res, next) {
  try {
    const {
      full_name,
      email,
      phone,
      audience_type,
      batch_id,
      coupon_code = null,
      payment_plan = 'full',
      initial_payment_amount = 0,
      payment_method = 'upi',
      transaction_reference = null,
    } = req.body;

    const result = await createEnrolmentTransactional({
      fullName: full_name,
      email,
      phone,
      audienceType: audience_type,
      batchId: batch_id,
      couponCode: coupon_code,
      paymentPlan: payment_plan,
      initialPaymentAmount: initial_payment_amount,
      paymentMethod: payment_method,
      transactionReference: transaction_reference,
      recordedBy: req.admin.id,
    });

    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'enrolment.create',
      entityType: 'enrolment',
      entityId: result.enrolment.id,
      req,
    });
    return created(res, result);
  } catch (err) {
    next(err);
  }
}

async function adminCancelEnrolment(req, res, next) {
  try {
    await withTransaction(async (conn) => {
      const [rows] = await conn.execute('SELECT * FROM enrolments WHERE id = ? FOR UPDATE', [req.params.id]);
      const enrolment = rows[0];
      if (!enrolment) throw AppError.notFound('Enrolment not found');
      await conn.execute(
        "UPDATE enrolments SET status = 'cancelled', cancelled_at = NOW(3) WHERE id = ?",
        [req.params.id]
      );
      await recalculateBatchSeatsTx(conn, enrolment.batch_id);
    });
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'enrolment.cancel',
      entityType: 'enrolment',
      entityId: req.params.id,
      req,
    });
    return ok(res, { cancelled: true });
  } catch (err) {
    next(err);
  }
}

async function adminRecordPayment(req, res, next) {
  try {
    const { enrolment_id, amount, payment_method = 'upi', transaction_reference = null, notes = null } = req.body;
    const paidAmount = roundMoney(Number(amount));
    if (!paidAmount || paidAmount <= 0) {
      throw AppError.badRequest('Payment amount must be greater than 0');
    }

    const payment = await withTransaction(async (conn) => {
      const [rows] = await conn.execute('SELECT * FROM enrolments WHERE id = ? FOR UPDATE', [enrolment_id]);
      const enrolment = rows[0];
      if (!enrolment) throw AppError.notFound('Enrolment not found');

      const newPaid = roundMoney(Number(enrolment.amount_paid) + paidAmount);
      if (newPaid > Number(enrolment.total_payable)) {
        throw AppError.badRequest('Total paid cannot exceed total payable');
      }

      const [instRows] = await conn.execute(
        'SELECT COUNT(*) AS cnt FROM payments WHERE enrolment_id = ?',
        [enrolment_id]
      );
      const installmentNum = Number(instRows[0].cnt || 0) + 1;

      const paymentId = uuidv4();
      await conn.execute(
        `INSERT INTO payments (
          id, enrolment_id, student_id, amount, currency, payment_method, transaction_reference, installment_number, status, recorded_by, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)`,
        [paymentId, enrolment_id, enrolment.student_id, paidAmount, enrolment.currency, payment_method, transaction_reference, installmentNum, req.admin.id, notes]
      );

      const nextStatus = newPaid >= Number(enrolment.total_payable) ? 'paid' : 'partial';
      await conn.execute(
        'UPDATE enrolments SET amount_paid = ?, payment_status = ? WHERE id = ?',
        [newPaid, nextStatus, enrolment_id]
      );

      const [pRows] = await conn.execute('SELECT * FROM payments WHERE id = ?', [paymentId]);
      return pRows[0];
    });

    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'payment.record',
      entityType: 'payment',
      entityId: payment.id,
      details: { enrolment_id, amount: paidAmount },
      req,
    });
    return created(res, payment);
  } catch (err) {
    next(err);
  }
}

async function adminListCoupons(req, res, next) {
  try {
    const rows = await query('SELECT * FROM coupons WHERE deleted_at IS NULL ORDER BY created_at DESC');
    return ok(res, rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
  } catch (err) {
    next(err);
  }
}

async function adminCreateCoupon(req, res, next) {
  try {
    const {
      code,
      description = null,
      discount_type = 'percentage',
      discount_value,
      max_discount_amount = null,
      min_order_amount = 0,
      max_uses = null,
      valid_until = null,
    } = req.body;
    const id = uuidv4();
    await query(
      `INSERT INTO coupons (
        id, code, description, discount_type, discount_value, max_discount_amount, min_order_amount, max_uses, valid_until, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        id, String(code).trim().toUpperCase(), description, discount_type, discount_value,
        max_discount_amount, min_order_amount, max_uses, valid_until ? new Date(valid_until) : null,
      ]
    );
    const row = await queryOne('SELECT * FROM coupons WHERE id = ?', [id]);
    return created(res, { ...row, is_active: Boolean(row.is_active) });
  } catch (err) {
    next(err);
  }
}

async function adminToggleCoupon(req, res, next) {
  try {
    await query('UPDATE coupons SET is_active = NOT is_active WHERE id = ? AND deleted_at IS NULL', [
      req.params.id,
    ]);
    const row = await queryOne('SELECT * FROM coupons WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Coupon not found');
    return ok(res, { ...row, is_active: Boolean(row.is_active) });
  } catch (err) {
    next(err);
  }
}

async function adminDeleteCoupon(req, res, next) {
  try {
    await query('UPDATE coupons SET deleted_at = NOW(3) WHERE id = ?', [req.params.id]);
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  previewPricing,
  createPublicEnrolment,
  adminListStudents,
  adminGetStudent,
  adminCreateStudent,
  adminUpdateStudent,
  adminListEnrolments,
  adminCreateEnrolment,
  adminCancelEnrolment,
  adminRecordPayment,
  adminListCoupons,
  adminCreateCoupon,
  adminToggleCoupon,
  adminDeleteCoupon,
};
