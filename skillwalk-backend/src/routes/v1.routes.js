const express = require('express');
const multer = require('multer');
const env = require('../config/env');
const { authenticateAdmin, requirePermission } = require('../middleware/auth');
const { sensitiveRateLimiter } = require('../middleware/rateLimit');

const authCtrl = require('../controllers/auth.controller');
const coursesCtrl = require('../controllers/courses.controller');
const batchesCtrl = require('../controllers/batches.controller');
const curriculumCtrl = require('../controllers/curriculum.controller');
const trainersCtrl = require('../controllers/trainers.controller');
const studentsCtrl = require('../controllers/students.controller');
const enquiriesCtrl = require('../controllers/enquiries.controller');
const cmsCtrl = require('../controllers/cms.controller');
const uploadsCtrl = require('../controllers/uploads.controller');
const reportsCtrl = require('../controllers/reports.controller');
const adminCtrl = require('../controllers/admin.controller');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadBytes },
});

// Rate-limited public & auth mutation endpoints
router.post('/auth/login', sensitiveRateLimiter, authCtrl.login);
router.post('/enquiries', sensitiveRateLimiter, enquiriesCtrl.createPublicEnquiry);
router.post('/enrolments', sensitiveRateLimiter, studentsCtrl.createPublicEnrolment);

// Auth
router.post('/auth/refresh', authCtrl.refreshSession);
router.post('/auth/logout', authCtrl.logout);
router.get('/auth/me', authenticateAdmin, authCtrl.me);
router.post('/auth/change-password', authenticateAdmin, authCtrl.changePassword);

// Public Catalog & Site Content
router.get('/categories', coursesCtrl.listPublicCategories);
router.get('/courses', coursesCtrl.listPublicCourses);
router.get('/courses/:id_or_slug', coursesCtrl.getPublicCourse);
router.get('/courses/:id/batches', batchesCtrl.listPublicCourseBatches);
router.get('/batches/upcoming', batchesCtrl.listUpcomingBatches);
router.get('/courses/:id/curriculum', curriculumCtrl.getPublicCourseCurriculum);
router.get('/trainers', trainersCtrl.listPublicTrainers);
router.get('/testimonials', cmsCtrl.listPublicTestimonials);
router.get('/cms/pages/:slug', cmsCtrl.getPublicCmsPage);
router.post('/pricing/preview', studentsCtrl.previewPricing);

// Uploads
router.post('/uploads', authenticateAdmin, requirePermission('uploads.manage'), upload.single('file'), uploadsCtrl.uploadFile);
router.get('/uploads', authenticateAdmin, requirePermission('uploads.manage'), uploadsCtrl.listMediaFiles);
router.get('/uploads/:id/file', uploadsCtrl.serveUploadedFile);

// Admin Courses & Categories
router.get('/admin/courses', authenticateAdmin, requirePermission('courses.view'), coursesCtrl.adminListCourses);
router.post('/admin/courses', authenticateAdmin, requirePermission('courses.manage'), coursesCtrl.adminCreateCourse);
router.get('/admin/courses/:id', authenticateAdmin, requirePermission('courses.view'), coursesCtrl.adminGetCourse);
router.put('/admin/courses/:id', authenticateAdmin, requirePermission('courses.manage'), coursesCtrl.adminUpdateCourse);
router.delete('/admin/courses/:id', authenticateAdmin, requirePermission('courses.manage'), coursesCtrl.adminDeleteCourse);
router.patch('/admin/courses/:id/publish', authenticateAdmin, requirePermission('courses.manage'), coursesCtrl.adminPublishCourse);
router.post('/admin/courses/:id/duplicate', authenticateAdmin, requirePermission('courses.manage'), coursesCtrl.adminDuplicateCourse);

router.get('/admin/categories', authenticateAdmin, requirePermission('courses.view'), coursesCtrl.adminListCategories);
router.post('/admin/categories', authenticateAdmin, requirePermission('courses.manage'), coursesCtrl.adminCreateCategory);
router.put('/admin/categories/:id', authenticateAdmin, requirePermission('courses.manage'), coursesCtrl.adminUpdateCategory);
router.delete('/admin/categories/:id', authenticateAdmin, requirePermission('courses.manage'), coursesCtrl.adminDeleteCategory);

// Admin Batches
router.get('/admin/batches', authenticateAdmin, requirePermission('batches.view'), batchesCtrl.adminListBatches);
router.post('/admin/batches', authenticateAdmin, requirePermission('batches.manage'), batchesCtrl.adminCreateBatch);
router.get('/admin/batches/:id', authenticateAdmin, requirePermission('batches.view'), batchesCtrl.adminGetBatch);
router.put('/admin/batches/:id', authenticateAdmin, requirePermission('batches.manage'), batchesCtrl.adminUpdateBatch);
router.delete('/admin/batches/:id', authenticateAdmin, requirePermission('batches.manage'), batchesCtrl.adminDeleteBatch);
router.patch('/admin/batches/:id/status', authenticateAdmin, requirePermission('batches.manage'), batchesCtrl.adminUpdateBatchStatus);
router.post('/admin/batches/:id/schedules', authenticateAdmin, requirePermission('batches.manage'), batchesCtrl.adminAddBatchSchedule);
router.delete('/admin/batches/:batch_id/schedules/:schedule_id', authenticateAdmin, requirePermission('batches.manage'), batchesCtrl.adminDeleteBatchSchedule);
router.put('/admin/batches/:id/trainers', authenticateAdmin, requirePermission('batches.manage'), batchesCtrl.adminAssignBatchTrainers);

// Admin Curriculum
router.get('/admin/curriculum/courses/:course_id', authenticateAdmin, requirePermission('curriculum.view'), curriculumCtrl.adminGetCourseCurriculum);
router.post('/admin/curriculum/modules', authenticateAdmin, requirePermission('curriculum.manage'), curriculumCtrl.adminCreateModule);
router.put('/admin/curriculum/modules/:id', authenticateAdmin, requirePermission('curriculum.manage'), curriculumCtrl.adminUpdateModule);
router.delete('/admin/curriculum/modules/:id', authenticateAdmin, requirePermission('curriculum.manage'), curriculumCtrl.adminDeleteModule);
router.patch('/admin/curriculum/modules/reorder', authenticateAdmin, requirePermission('curriculum.manage'), curriculumCtrl.adminReorderModules);
router.post('/admin/curriculum/lessons', authenticateAdmin, requirePermission('curriculum.manage'), curriculumCtrl.adminCreateLesson);
router.put('/admin/curriculum/lessons/:id', authenticateAdmin, requirePermission('curriculum.manage'), curriculumCtrl.adminUpdateLesson);
router.delete('/admin/curriculum/lessons/:id', authenticateAdmin, requirePermission('curriculum.manage'), curriculumCtrl.adminDeleteLesson);
router.patch('/admin/curriculum/lessons/reorder', authenticateAdmin, requirePermission('curriculum.manage'), curriculumCtrl.adminReorderLessons);

// Admin Trainers
router.get('/admin/trainers', authenticateAdmin, requirePermission('trainers.view'), trainersCtrl.adminListTrainers);
router.post('/admin/trainers', authenticateAdmin, requirePermission('trainers.manage'), trainersCtrl.adminCreateTrainer);
router.put('/admin/trainers/:id', authenticateAdmin, requirePermission('trainers.manage'), trainersCtrl.adminUpdateTrainer);
router.delete('/admin/trainers/:id', authenticateAdmin, requirePermission('trainers.manage'), trainersCtrl.adminDeleteTrainer);

// Admin Students, Enrolments, Payments & Coupons
router.get('/admin/students', authenticateAdmin, requirePermission('students.view'), studentsCtrl.adminListStudents);
router.post('/admin/students', authenticateAdmin, requirePermission('students.manage'), studentsCtrl.adminCreateStudent);
router.get('/admin/students/:id', authenticateAdmin, requirePermission('students.view'), studentsCtrl.adminGetStudent);
router.put('/admin/students/:id', authenticateAdmin, requirePermission('students.manage'), studentsCtrl.adminUpdateStudent);
router.get('/admin/enrolments', authenticateAdmin, requirePermission('students.view'), studentsCtrl.adminListEnrolments);
router.post('/admin/enrolments', authenticateAdmin, requirePermission('students.manage'), studentsCtrl.adminCreateEnrolment);
router.patch('/admin/enrolments/:id/cancel', authenticateAdmin, requirePermission('students.manage'), studentsCtrl.adminCancelEnrolment);
router.post('/admin/payments', authenticateAdmin, requirePermission('students.manage'), studentsCtrl.adminRecordPayment);
router.get('/admin/coupons', authenticateAdmin, requirePermission('pricing.manage'), studentsCtrl.adminListCoupons);
router.post('/admin/coupons', authenticateAdmin, requirePermission('pricing.manage'), studentsCtrl.adminCreateCoupon);
router.patch('/admin/coupons/:id/toggle', authenticateAdmin, requirePermission('pricing.manage'), studentsCtrl.adminToggleCoupon);
router.delete('/admin/coupons/:id', authenticateAdmin, requirePermission('pricing.manage'), studentsCtrl.adminDeleteCoupon);

// Admin Enquiries
router.get('/admin/enquiries', authenticateAdmin, requirePermission('enquiries.view'), enquiriesCtrl.adminListEnquiries);
router.patch('/admin/enquiries/:id', authenticateAdmin, requirePermission('enquiries.manage'), enquiriesCtrl.adminUpdateEnquiry);
router.post('/admin/enquiries/:id/notes', authenticateAdmin, requirePermission('enquiries.manage'), enquiriesCtrl.adminAddEnquiryNote);
router.post('/admin/enquiries/:id/convert', authenticateAdmin, requirePermission('enquiries.manage'), enquiriesCtrl.adminConvertEnquiryToStudent);

// Admin CMS & Testimonials
router.get('/admin/cms/pages', authenticateAdmin, requirePermission('cms.view'), cmsCtrl.adminListCmsPages);
router.put('/admin/cms/sections/:id', authenticateAdmin, requirePermission('cms.manage'), cmsCtrl.adminUpdateCmsSection);
router.get('/admin/testimonials', authenticateAdmin, requirePermission('cms.view'), cmsCtrl.adminListTestimonials);
router.post('/admin/testimonials', authenticateAdmin, requirePermission('cms.manage'), cmsCtrl.adminCreateTestimonial);
router.put('/admin/testimonials/:id', authenticateAdmin, requirePermission('cms.manage'), cmsCtrl.adminUpdateTestimonial);
router.delete('/admin/testimonials/:id', authenticateAdmin, requirePermission('cms.manage'), cmsCtrl.adminDeleteTestimonial);

// Admin Dashboard & Reports
router.get('/admin/dashboard', authenticateAdmin, requirePermission('dashboard.view'), reportsCtrl.getDashboardOverview);
router.get('/admin/reports/:report_type', authenticateAdmin, requirePermission('reports.view'), reportsCtrl.getReport);
router.get('/admin/reports/:report_type/export', authenticateAdmin, requirePermission('reports.view'), reportsCtrl.exportReport);

// Admin RBAC, Users, Settings, Audit & Backup
router.get('/admin/users', authenticateAdmin, requirePermission('users.manage'), adminCtrl.adminListUsers);
router.post('/admin/users', authenticateAdmin, requirePermission('users.manage'), adminCtrl.adminCreateUser);
router.put('/admin/users/:id', authenticateAdmin, requirePermission('users.manage'), adminCtrl.adminUpdateUser);
router.get('/admin/roles', authenticateAdmin, requirePermission('users.manage'), adminCtrl.adminListRoles);
router.put('/admin/roles/:id/permissions', authenticateAdmin, requirePermission('users.manage'), adminCtrl.adminUpdateRolePermissions);
router.get('/admin/permissions', authenticateAdmin, requirePermission('users.manage'), adminCtrl.adminListPermissions);
router.get('/admin/settings', authenticateAdmin, requirePermission('settings.manage'), adminCtrl.adminListSettings);
router.put('/admin/settings/:key', authenticateAdmin, requirePermission('settings.manage'), adminCtrl.adminUpdateSetting);
router.get('/admin/audit-logs', authenticateAdmin, requirePermission('audit.view'), adminCtrl.adminListAuditLogs);
router.post('/admin/backup/verify', authenticateAdmin, requirePermission('settings.manage'), adminCtrl.adminRecordBackupVerification);

module.exports = router;
