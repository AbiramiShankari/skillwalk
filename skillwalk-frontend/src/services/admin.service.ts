import { apiRequest, getClientApiBase } from "@/lib/api/client";
import type {
  AdminUserSummary,
  ApplicationSetting,
  AuditLog,
  AuthUser,
  Batch,
  BatchDetail,
  BatchSchedule,
  CmsPageWithSections,
  CmsSection,
  Coupon,
  Course,
  CourseCategory,
  CurriculumLesson,
  CurriculumModule,
  DashboardOverview,
  EnquiryDetail,
  EnquiryNote,
  Enrolment,
  EnrolmentSummary,
  MediaFile,
  PaginatedData,
  Payment,
  Permission,
  PublicCurriculumModule,
  ReportPayload,
  RoleWithPermissions,
  Student,
  StudentDetail,
  Testimonial,
  Trainer,
  TrainerDetail,
} from "@/types/api";

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") sp.set(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const authService = {
  login: (email: string, password: string) =>
    apiRequest<AuthUser>("/auth/login", { method: "POST", body: { email, password } }),
  logout: () => apiRequest<{ logged_out: boolean }>("/auth/logout", { method: "POST" }),
  me: () => apiRequest<AuthUser>("/auth/me"),
  refresh: () => apiRequest<AuthUser>("/auth/refresh", { method: "POST" }),
  changePassword: (current_password: string, new_password: string) =>
    apiRequest<{ updated: boolean }>("/auth/change-password", {
      method: "POST",
      body: { current_password, new_password },
    }),
};

export const adminService = {
  getDashboard: (params: { start_date?: string; end_date?: string } = {}) =>
    apiRequest<DashboardOverview>(`/admin/dashboard${qs(params)}`),

  // Courses & Categories
  listCourses: (params: { search?: string; status?: string; audience?: string; category_id?: string; page?: number; per_page?: number } = {}) =>
    apiRequest<PaginatedData<Course>>(`/admin/courses${qs(params)}`),
  getCourse: (id: string) => apiRequest<Course>(`/admin/courses/${id}`),
  createCourse: (body: Record<string, unknown>) =>
    apiRequest<Course>("/admin/courses", { method: "POST", body }),
  updateCourse: (id: string, body: Record<string, unknown>) =>
    apiRequest<Course>(`/admin/courses/${id}`, { method: "PUT", body }),
  publishCourse: (id: string, status: "published" | "draft" | "archived") =>
    apiRequest<Course>(`/admin/courses/${id}/publish`, { method: "PATCH", body: { status } }),
  duplicateCourse: (id: string) =>
    apiRequest<Course>(`/admin/courses/${id}/duplicate`, { method: "POST" }),
  deleteCourse: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/courses/${id}`, { method: "DELETE" }),

  listCategories: () => apiRequest<CourseCategory[]>("/admin/categories"),
  createCategory: (body: { name: string; slug?: string; description?: string; sort_order?: number; is_active?: boolean }) =>
    apiRequest<CourseCategory>("/admin/categories", { method: "POST", body }),
  updateCategory: (id: string, body: { name: string; slug?: string; description?: string; sort_order?: number; is_active?: boolean }) =>
    apiRequest<CourseCategory>(`/admin/categories/${id}`, { method: "PUT", body }),
  deleteCategory: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/categories/${id}`, { method: "DELETE" }),

  // Batches
  listBatches: (params: { course_id?: string; status?: string; search?: string; page?: number; per_page?: number } = {}) =>
    apiRequest<PaginatedData<BatchDetail>>(`/admin/batches${qs(params)}`),
  getBatch: (id: string) => apiRequest<BatchDetail>(`/admin/batches/${id}`),
  createBatch: (body: Record<string, unknown>) =>
    apiRequest<BatchDetail>("/admin/batches", { method: "POST", body }),
  updateBatch: (id: string, body: Record<string, unknown>) =>
    apiRequest<BatchDetail>(`/admin/batches/${id}`, { method: "PUT", body }),
  updateBatchStatus: (id: string, status: string, registration_status?: string) =>
    apiRequest<Batch>(`/admin/batches/${id}/status`, { method: "PATCH", body: { status, registration_status } }),
  deleteBatch: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/batches/${id}`, { method: "DELETE" }),
  addBatchSchedule: (batchId: string, body: Record<string, unknown>) =>
    apiRequest<BatchSchedule>(`/admin/batches/${batchId}/schedules`, { method: "POST", body }),
  deleteBatchSchedule: (batchId: string, scheduleId: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/batches/${batchId}/schedules/${scheduleId}`, { method: "DELETE" }),
  assignBatchTrainers: (batchId: string, assignments: Array<{ trainer_id: string; role?: string }>) =>
    apiRequest<Trainer[]>(`/admin/batches/${batchId}/trainers`, { method: "PUT", body: { assignments } }),

  // Curriculum
  getCourseCurriculum: (courseId: string) =>
    apiRequest<PublicCurriculumModule[]>(`/admin/curriculum/courses/${courseId}`),
  createModule: (body: Record<string, unknown>) =>
    apiRequest<CurriculumModule>("/admin/curriculum/modules", { method: "POST", body }),
  updateModule: (id: string, body: Record<string, unknown>) =>
    apiRequest<CurriculumModule>(`/admin/curriculum/modules/${id}`, { method: "PUT", body }),
  deleteModule: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/curriculum/modules/${id}`, { method: "DELETE" }),
  reorderModules: (items: Array<{ id: string; sort_order: number }>) =>
    apiRequest<{ reordered: boolean }>("/admin/curriculum/modules/reorder", { method: "PATCH", body: { items } }),
  createLesson: (body: Record<string, unknown>) =>
    apiRequest<CurriculumLesson>("/admin/curriculum/lessons", { method: "POST", body }),
  updateLesson: (id: string, body: Record<string, unknown>) =>
    apiRequest<CurriculumLesson>(`/admin/curriculum/lessons/${id}`, { method: "PUT", body }),
  deleteLesson: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/curriculum/lessons/${id}`, { method: "DELETE" }),
  reorderLessons: (items: Array<{ id: string; sort_order: number }>) =>
    apiRequest<{ reordered: boolean }>("/admin/curriculum/lessons/reorder", { method: "PATCH", body: { items } }),

  // Trainers
  listTrainers: (params: { search?: string; availability?: string; page?: number; per_page?: number } = {}) =>
    apiRequest<PaginatedData<TrainerDetail>>(`/admin/trainers${qs(params)}`),
  createTrainer: (body: Record<string, unknown>) =>
    apiRequest<Trainer>("/admin/trainers", { method: "POST", body }),
  updateTrainer: (id: string, body: Record<string, unknown>) =>
    apiRequest<Trainer>(`/admin/trainers/${id}`, { method: "PUT", body }),
  deleteTrainer: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/trainers/${id}`, { method: "DELETE" }),

  // Students, Enrolments, Payments & Coupons
  listStudents: (params: { search?: string; status?: string; audience?: string; page?: number; per_page?: number } = {}) =>
    apiRequest<PaginatedData<Student>>(`/admin/students${qs(params)}`),
  getStudent: (id: string) => apiRequest<StudentDetail>(`/admin/students/${id}`),
  createStudent: (body: Record<string, unknown>) =>
    apiRequest<Student>("/admin/students", { method: "POST", body }),
  updateStudent: (id: string, body: Record<string, unknown>) =>
    apiRequest<Student>(`/admin/students/${id}`, { method: "PUT", body }),

  listEnrolments: (params: { page?: number; per_page?: number } = {}) =>
    apiRequest<PaginatedData<EnrolmentSummary>>(`/admin/enrolments${qs(params)}`),
  createEnrolment: (body: Record<string, unknown>) =>
    apiRequest<{ enrolment: Enrolment; student: Student }>("/admin/enrolments", { method: "POST", body }),
  cancelEnrolment: (id: string) =>
    apiRequest<Enrolment>(`/admin/enrolments/${id}/cancel`, { method: "PATCH" }),
  recordPayment: (body: Record<string, unknown>) =>
    apiRequest<Payment>("/admin/payments", { method: "POST", body }),

  listCoupons: () => apiRequest<Coupon[]>("/admin/coupons"),
  createCoupon: (body: Record<string, unknown>) =>
    apiRequest<Coupon>("/admin/coupons", { method: "POST", body }),
  toggleCoupon: (id: string) =>
    apiRequest<Coupon>(`/admin/coupons/${id}/toggle`, { method: "PATCH" }),
  deleteCoupon: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/coupons/${id}`, { method: "DELETE" }),

  // Enquiries
  listEnquiries: (params: { search?: string; status?: string; audience?: string; course_id?: string; page?: number; per_page?: number } = {}) =>
    apiRequest<PaginatedData<EnquiryDetail>>(`/admin/enquiries${qs(params)}`),
  updateEnquiry: (id: string, body: Record<string, unknown>) =>
    apiRequest<EnquiryDetail>(`/admin/enquiries/${id}`, { method: "PATCH", body }),
  addEnquiryNote: (id: string, note: string) =>
    apiRequest<EnquiryNote>(`/admin/enquiries/${id}/notes`, { method: "POST", body: { note } }),
  convertEnquiry: (id: string, body: { batch_id?: string; city?: string; organization_or_college?: string } = {}) =>
    apiRequest<Student>(`/admin/enquiries/${id}/convert`, { method: "POST", body }),

  // CMS & Testimonials
  listCmsPages: () => apiRequest<CmsPageWithSections[]>("/admin/cms/pages"),
  updateCmsSection: (id: string, body: { title?: string; subtitle?: string; content: Record<string, unknown>; sort_order?: number; is_visible?: boolean }) =>
    apiRequest<CmsSection>(`/admin/cms/sections/${id}`, { method: "PUT", body }),

  listTestimonials: () => apiRequest<Testimonial[]>("/admin/testimonials"),
  createTestimonial: (body: Record<string, unknown>) =>
    apiRequest<Testimonial>("/admin/testimonials", { method: "POST", body }),
  updateTestimonial: (id: string, body: Record<string, unknown>) =>
    apiRequest<Testimonial>(`/admin/testimonials/${id}`, { method: "PUT", body }),
  deleteTestimonial: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/admin/testimonials/${id}`, { method: "DELETE" }),

  // Reports
  getReport: (reportType: string, params: { start_date?: string; end_date?: string } = {}) =>
    apiRequest<ReportPayload>(`/admin/reports/${reportType}${qs(params)}`),
  getReportExportUrl: (reportType: string, format: "xlsx" | "pdf", params: { start_date?: string; end_date?: string } = {}) =>
    `${getClientApiBase()}/admin/reports/${reportType}/export${qs({ ...params, format })}`,

  // Users, Roles, Settings, Audit & Uploads
  listUsers: () => apiRequest<AdminUserSummary[]>("/admin/users"),
  createUser: (body: Record<string, unknown>) =>
    apiRequest<AdminUserSummary>("/admin/users", { method: "POST", body }),
  updateUser: (id: string, body: Record<string, unknown>) =>
    apiRequest<AdminUserSummary>(`/admin/users/${id}`, { method: "PUT", body }),
  listRoles: () => apiRequest<RoleWithPermissions[]>("/admin/roles"),
  listPermissions: () => apiRequest<Permission[]>("/admin/permissions"),
  updateRolePermissions: (roleId: string, permission_ids: string[]) =>
    apiRequest<{ updated: boolean }>(`/admin/roles/${roleId}/permissions`, { method: "PUT", body: { permission_ids } }),

  listSettings: () => apiRequest<ApplicationSetting[]>("/admin/settings"),
  updateSetting: (key: string, setting_value: Record<string, unknown>, description?: string) =>
    apiRequest<ApplicationSetting>(`/admin/settings/${key}`, { method: "PUT", body: { setting_value, description } }),
  listAuditLogs: (params: { page?: number; per_page?: number } = {}) =>
    apiRequest<PaginatedData<AuditLog>>(`/admin/audit-logs${qs(params)}`),
  verifyBackup: () =>
    apiRequest<{ verified_at: string; recommended_command: string }>("/admin/backup/verify", { method: "POST" }),

  uploadFile: (file: File, folder = "general") => {
    const fd = new FormData();
    fd.append("folder", folder);
    fd.append("file", file);
    return apiRequest<MediaFile>("/uploads", { method: "POST", body: fd, isMultipart: true });
  },
};
