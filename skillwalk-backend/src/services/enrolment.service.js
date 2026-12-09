const { v4: uuidv4 } = require('uuid');
const { withTransaction } = require('../config/database');
const AppError = require('../utils/errors');
const { computePriceBreakdown, roundMoney } = require('./pricing.service');

async function recalculateBatchSeatsTx(conn, batchId) {
  const [batchRows] = await conn.execute(
    'SELECT * FROM batches WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
    [batchId]
  );
  const batch = batchRows[0];
  if (!batch) return;

  const [countRows] = await conn.execute(
    "SELECT COUNT(*) AS cnt FROM enrolments WHERE batch_id = ? AND status = 'confirmed' AND deleted_at IS NULL",
    [batchId]
  );
  const confirmedCount = Number(countRows[0].cnt || 0);
  const availableSeats = Math.max(batch.max_capacity - confirmedCount, 0);

  let nextStatus = batch.status;
  let nextRegStatus = batch.registration_status;

  if (availableSeats === 0) {
    nextStatus = 'full';
    nextRegStatus = 'closed';
  } else {
    const threshold = Math.ceil(batch.max_capacity * 0.2);
    if (availableSeats <= threshold && (batch.status === 'registration_open' || batch.status === 'full')) {
      nextStatus = 'filling_fast';
      nextRegStatus = 'closing_soon';
    } else if (batch.status === 'full' || batch.status === 'filling_fast') {
      nextStatus = 'registration_open';
      nextRegStatus = 'open';
    }
  }

  await conn.execute(
    'UPDATE batches SET available_seats = ?, status = ?, registration_status = ? WHERE id = ?',
    [availableSeats, nextStatus, nextRegStatus, batchId]
  );
}

async function createEnrolmentTransactional({
  fullName,
  email,
  phone,
  audienceType,
  city = null,
  organizationOrCollege = null,
  batchId,
  couponCode = null,
  paymentPlan = 'full',
  initialPaymentAmount = 0,
  paymentMethod = 'upi',
  transactionReference = null,
  notes = null,
  recordedBy = null,
}) {
  return withTransaction(async (conn) => {
    const [batchRows] = await conn.execute(
      'SELECT * FROM batches WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
      [batchId]
    );
    const batch = batchRows[0];
    if (!batch) {
      throw AppError.notFound('Batch not found');
    }

    const [courseRows] = await conn.execute(
      'SELECT * FROM courses WHERE id = ? AND deleted_at IS NULL',
      [batch.course_id]
    );
    const course = courseRows[0];
    if (!course) {
      throw AppError.notFound('Course not found');
    }

    if (!recordedBy) {
      if (course.status !== 'published') {
        throw AppError.badRequest('Course is not currently open for public registration');
      }
      if (!['upcoming', 'registration_open', 'filling_fast'].includes(batch.status)) {
        throw AppError.badRequest('Batch is not open for registration');
      }
      if (batch.registration_status === 'closed') {
        throw AppError.badRequest('Registration for this batch is closed');
      }
    }

    const [countRows] = await conn.execute(
      "SELECT COUNT(*) AS cnt FROM enrolments WHERE batch_id = ? AND status = 'confirmed' AND deleted_at IS NULL",
      [batchId]
    );
    const confirmedCount = Number(countRows[0].cnt || 0);
    if (confirmedCount >= batch.max_capacity) {
      throw AppError.conflict('This batch is already full');
    }

    const pricing = await computePriceBreakdown({
      course,
      batch,
      couponCode,
      conn,
    });

    const normalizedEmail = String(email).trim().toLowerCase();
    const [existingStudents] = await conn.execute(
      'SELECT * FROM students WHERE LOWER(email) = ? AND deleted_at IS NULL FOR UPDATE',
      [normalizedEmail]
    );

    let studentId;
    if (existingStudents.length > 0) {
      studentId = existingStudents[0].id;
      await conn.execute(
        `UPDATE students SET full_name = ?, phone = ?, audience_type = ?, city = COALESCE(?, city), organization_or_college = COALESCE(?, organization_or_college) WHERE id = ?`,
        [fullName, phone, audienceType, city, organizationOrCollege, studentId]
      );
    } else {
      studentId = uuidv4();
      const studentCode = `SW-${uuidv4().slice(0, 8).toUpperCase()}`;
      await conn.execute(
        `INSERT INTO students (id, student_code, full_name, email, phone, audience_type, city, organization_or_college, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [studentId, studentCode, fullName, normalizedEmail, phone, audienceType, city, organizationOrCollege]
      );
    }

    const [dupEnrolments] = await conn.execute(
      "SELECT id FROM enrolments WHERE student_id = ? AND batch_id = ? AND status IN ('pending', 'confirmed', 'waitlisted') AND deleted_at IS NULL",
      [studentId, batchId]
    );
    if (dupEnrolments.length > 0) {
      throw AppError.conflict('Student is already enrolled in this batch');
    }

    const initialPaid = roundMoney(Number(initialPaymentAmount || 0));
    if (initialPaid < 0 || initialPaid > pricing.final_payable) {
      throw AppError.badRequest('Initial payment amount cannot exceed total payable');
    }

    let paymentStatus = 'pending';
    if (initialPaid > 0 && initialPaid < pricing.final_payable) {
      paymentStatus = 'partial';
    } else if (initialPaid >= pricing.final_payable && pricing.final_payable > 0) {
      paymentStatus = 'paid';
    } else if (pricing.final_payable === 0) {
      paymentStatus = 'paid';
    }

    const enrolmentId = uuidv4();
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const enrolmentNumber = `ENR-${today}-${uuidv4().slice(0, 6).toUpperCase()}`;

    await conn.execute(
      `INSERT INTO enrolments (
        id, enrolment_number, student_id, course_id, batch_id, coupon_id,
        base_amount, discount_amount, coupon_discount_amount, tax_amount, registration_fee,
        total_payable, amount_paid, currency, payment_plan, payment_status, status, confirmed_at, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', NOW(3), ?)`,
      [
        enrolmentId,
        enrolmentNumber,
        studentId,
        course.id,
        batchId,
        pricing.coupon_id,
        pricing.base_price,
        pricing.discount_amount,
        pricing.coupon_discount,
        pricing.tax_amount,
        pricing.registration_fee,
        pricing.final_payable,
        initialPaid,
        pricing.currency,
        paymentPlan,
        paymentStatus,
        notes,
      ]
    );

    if (initialPaid > 0) {
      await conn.execute(
        `INSERT INTO payments (
          id, enrolment_id, student_id, amount, currency, payment_method, transaction_reference, installment_number, status, recorded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'completed', ?)`,
        [uuidv4(), enrolmentId, studentId, initialPaid, pricing.currency, paymentMethod, transactionReference, recordedBy]
      );
    }

    if (pricing.coupon_id) {
      await conn.execute('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [
        pricing.coupon_id,
      ]);
    }

    await recalculateBatchSeatsTx(conn, batchId);

    const [createdRows] = await conn.execute('SELECT * FROM enrolments WHERE id = ?', [enrolmentId]);
    return {
      enrolment: createdRows[0],
      student_id: studentId,
      pricing,
    };
  });
}

module.exports = {
  recalculateBatchSeatsTx,
  createEnrolmentTransactional,
};
