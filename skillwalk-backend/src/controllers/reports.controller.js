const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { query, queryOne } = require('../config/database');
const AppError = require('../utils/errors');
const { ok } = require('../utils/response');

async function getDashboardOverview(req, res, next) {
  try {
    const totalCourses = await queryOne('SELECT COUNT(*) AS cnt FROM courses WHERE deleted_at IS NULL');
    const pubCourses = await queryOne("SELECT COUNT(*) AS cnt FROM courses WHERE deleted_at IS NULL AND status = 'published'");
    const activeBatches = await queryOne("SELECT COUNT(*) AS cnt FROM batches WHERE deleted_at IS NULL AND status IN ('upcoming','registration_open','filling_fast','ongoing')");
    const upcomingBatchesCount = await queryOne('SELECT COUNT(*) AS cnt FROM batches WHERE deleted_at IS NULL AND start_date >= CURDATE()');
    const totalEnquiries = await queryOne('SELECT COUNT(*) AS cnt FROM enquiries WHERE deleted_at IS NULL');
    const newEnquiries = await queryOne("SELECT COUNT(*) AS cnt FROM enquiries WHERE deleted_at IS NULL AND lead_status = 'new'");
    const totalStudents = await queryOne('SELECT COUNT(*) AS cnt FROM students WHERE deleted_at IS NULL');
    const activeEnrolments = await queryOne("SELECT COUNT(*) AS cnt FROM enrolments WHERE deleted_at IS NULL AND status = 'confirmed'");
    const revenue = await queryOne("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'completed'");
    const pendingBalance = await queryOne("SELECT COALESCE(SUM(total_payable - amount_paid), 0) AS total FROM enrolments WHERE deleted_at IS NULL AND payment_status IN ('pending', 'partial')");

    const recentEnquiries = await query(
      `SELECT e.id, e.student_name, e.email, e.phone, e.audience_type, e.lead_status, e.created_at, c.name AS course_name
       FROM enquiries e
       LEFT JOIN courses c ON c.id = e.interested_course_id
       WHERE e.deleted_at IS NULL
       ORDER BY e.created_at DESC
       LIMIT 5`
    );

    const upcomingBatchStarts = await query(
      `SELECT b.id, b.name, b.batch_code, c.name AS course_name, b.start_date, b.max_capacity, b.available_seats, b.status
       FROM batches b
       JOIN courses c ON c.id = b.course_id
       WHERE b.deleted_at IS NULL AND b.start_date >= CURDATE()
       ORDER BY b.start_date ASC
       LIMIT 6`
    );

    const enquiryFunnel = await query(
      `SELECT lead_status AS status, COUNT(*) AS count
       FROM enquiries
       WHERE deleted_at IS NULL
       GROUP BY lead_status`
    );

    const admissionStats = await query(
      `SELECT DATE_FORMAT(enrolled_at, '%Y-%m') AS month, COUNT(*) AS enrolments
       FROM enrolments
       WHERE deleted_at IS NULL AND status = 'confirmed'
       GROUP BY DATE_FORMAT(enrolled_at, '%Y-%m')
       ORDER BY month ASC
       LIMIT 6`
    );

    return ok(res, {
      total_courses: Number(totalCourses?.cnt || 0),
      published_courses: Number(pubCourses?.cnt || 0),
      active_batches: Number(activeBatches?.cnt || 0),
      upcoming_batches: Number(upcomingBatchesCount?.cnt || 0),
      total_enquiries: Number(totalEnquiries?.cnt || 0),
      new_enquiries: Number(newEnquiries?.cnt || 0),
      total_students: Number(totalStudents?.cnt || 0),
      active_enrolments: Number(activeEnrolments?.cnt || 0),
      total_revenue: String(Number(revenue?.total || 0).toFixed(2)),
      pending_balance: String(Number(pendingBalance?.total || 0).toFixed(2)),
      recent_enquiries: recentEnquiries || [],
      upcoming_batch_starts: upcomingBatchStarts || [],
      admission_stats: (admissionStats || []).map((s) => ({
        month: s.month,
        enrolments: Number(s.enrolments || 0),
      })),
      enquiry_funnel: (enquiryFunnel || []).map((f) => ({
        lead_status: f.status,
        count: Number(f.count || 0),
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function buildReportData(reportType, startDate = null, endDate = null) {
  switch (reportType) {
    case 'course-performance': {
      const rows = await query(
        `SELECT c.name, c.status,
                COUNT(DISTINCT b.id) AS batch_count,
                COUNT(DISTINCT e.id) AS enrolment_count,
                COALESCE(SUM(e.amount_paid), 0) AS revenue
         FROM courses c
         LEFT JOIN batches b ON b.course_id = c.id AND b.deleted_at IS NULL
         LEFT JOIN enrolments e ON e.course_id = c.id AND e.deleted_at IS NULL AND e.status = 'confirmed'
           AND (? IS NULL OR DATE(e.enrolled_at) >= ?)
           AND (? IS NULL OR DATE(e.enrolled_at) <= ?)
         WHERE c.deleted_at IS NULL
         GROUP BY c.id, c.name, c.status
         ORDER BY enrolment_count DESC`,
        [startDate, startDate, endDate, endDate]
      );
      return {
        report_type: reportType,
        title: 'Course Performance Report',
        columns: ['Course', 'Status', 'Batches', 'Enrolments', 'Revenue'],
        rows: rows.map((r) => [r.name, r.status, r.batch_count, r.enrolment_count, r.revenue]),
      };
    }
    case 'batch-admissions': {
      const rows = await query(
        `SELECT b.batch_code, b.name, c.name AS course_name, b.max_capacity, b.available_seats,
                (b.max_capacity - b.available_seats) AS filled_seats, b.status
         FROM batches b JOIN courses c ON c.id = b.course_id
         WHERE b.deleted_at IS NULL ORDER BY b.start_date DESC`
      );
      return {
        report_type: reportType,
        title: 'Batch-wise Admissions Report',
        columns: ['Batch Code', 'Batch Name', 'Course', 'Capacity', 'Available', 'Filled', 'Status'],
        rows: rows.map((r) => [r.batch_code, r.name, r.course_name, r.max_capacity, r.available_seats, r.filled_seats, r.status]),
      };
    }
    case 'student-registrations': {
      const rows = await query(
        `SELECT s.student_code, s.full_name, s.email, s.phone, s.audience_type, s.status, s.created_at
         FROM students s WHERE s.deleted_at IS NULL
         AND (? IS NULL OR DATE(s.created_at) >= ?) AND (? IS NULL OR DATE(s.created_at) <= ?)
         ORDER BY s.created_at DESC`,
        [startDate, startDate, endDate, endDate]
      );
      return {
        report_type: reportType,
        title: 'Student Registrations Report',
        columns: ['Code', 'Name', 'Email', 'Phone', 'Audience', 'Status', 'Registered At'],
        rows: rows.map((r) => [r.student_code, r.full_name, r.email, r.phone, r.audience_type, r.status, r.created_at]),
      };
    }
    case 'enquiry-conversion': {
      const rows = await query(
        `SELECT lead_status, COUNT(*) AS count FROM enquiries WHERE deleted_at IS NULL GROUP BY lead_status`
      );
      return {
        report_type: reportType,
        title: 'Enquiry Conversion Report',
        columns: ['Lead Status', 'Count'],
        rows: rows.map((r) => [r.lead_status, r.count]),
      };
    }
    case 'pending-payments': {
      const rows = await query(
        `SELECT e.enrolment_number, s.full_name, c.name AS course_name, e.total_payable, e.amount_paid,
                (e.total_payable - e.amount_paid) AS balance_due, e.payment_status
         FROM enrolments e
         JOIN students s ON s.id = e.student_id
         JOIN courses c ON c.id = e.course_id
         WHERE e.deleted_at IS NULL AND e.payment_status IN ('pending', 'partial')
         ORDER BY e.enrolled_at DESC`
      );
      return {
        report_type: reportType,
        title: 'Pending Payments Report',
        columns: ['Enrolment #', 'Student', 'Course', 'Total Payable', 'Paid', 'Balance Due', 'Status'],
        rows: rows.map((r) => [r.enrolment_number, r.full_name, r.course_name, r.total_payable, r.amount_paid, r.balance_due, r.payment_status]),
      };
    }
    case 'upcoming-batches': {
      const rows = await query(
        `SELECT b.batch_code, b.name, c.name AS course_name, b.start_date, b.available_seats, b.status
         FROM batches b JOIN courses c ON c.id = b.course_id
         WHERE b.deleted_at IS NULL AND b.start_date >= CURDATE() ORDER BY b.start_date ASC`
      );
      return {
        report_type: reportType,
        title: 'Upcoming Batches Report',
        columns: ['Batch Code', 'Name', 'Course', 'Start Date', 'Available Seats', 'Status'],
        rows: rows.map((r) => [r.batch_code, r.name, r.course_name, r.start_date, r.available_seats, r.status]),
      };
    }
    case 'trainer-assignments': {
      const rows = await query(
        `SELECT t.full_name, t.email, t.availability_status, COUNT(tb.batch_id) AS assigned_batches
         FROM trainers t LEFT JOIN trainer_batches tb ON tb.trainer_id = t.id
         WHERE t.deleted_at IS NULL GROUP BY t.id, t.full_name, t.email, t.availability_status`
      );
      return {
        report_type: reportType,
        title: 'Trainer Assignments Report',
        columns: ['Trainer', 'Email', 'Availability', 'Assigned Batches'],
        rows: rows.map((r) => [r.full_name, r.email, r.availability_status, r.assigned_batches]),
      };
    }
    case 'revenue-summary': {
      const rows = await query(
        `SELECT payment_method, COUNT(*) AS tx_count, COALESCE(SUM(amount), 0) AS total_amount
         FROM payments WHERE status = 'completed'
         AND (? IS NULL OR DATE(paid_at) >= ?) AND (? IS NULL OR DATE(paid_at) <= ?)
         GROUP BY payment_method`,
        [startDate, startDate, endDate, endDate]
      );
      return {
        report_type: reportType,
        title: 'Revenue Summary Report',
        columns: ['Payment Method', 'Transactions', 'Total Amount'],
        rows: rows.map((r) => [r.payment_method, r.tx_count, r.total_amount]),
      };
    }
    default:
      throw AppError.badRequest(`Unknown report type: ${reportType}`);
  }
}

async function getReport(req, res, next) {
  try {
    const { start_date = null, end_date = null } = req.query;
    const data = await buildReportData(req.params.report_type, start_date || null, end_date || null);
    return ok(res, data);
  } catch (err) {
    next(err);
  }
}

async function exportReport(req, res, next) {
  try {
    const { format = 'xlsx', start_date = null, end_date = null } = req.query;
    const data = await buildReportData(req.params.report_type, start_date || null, end_date || null);

    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${data.report_type}.pdf"`);
      const doc = new PDFDocument({ margin: 40 });
      doc.pipe(res);
      doc.fontSize(16).text(data.title, { underline: true });
      doc.moveDown();
      doc.fontSize(10).text(data.columns.join(' | '));
      doc.moveDown(0.5);
      for (const row of data.rows) {
        doc.text(row.map((c) => (c === null || c === undefined ? '' : String(c))).join(' | '));
      }
      doc.end();
      return;
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(data.title.slice(0, 30));
    ws.addRow(data.columns);
    for (const row of data.rows) {
      ws.addRow(row);
    }
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${data.report_type}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboardOverview,
  getReport,
  exportReport,
};
