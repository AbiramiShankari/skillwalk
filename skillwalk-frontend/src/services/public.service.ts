import { apiRequest } from "@/lib/api/client";
import type {
  CmsPageWithSections,
  CourseCategory,
  Enquiry,
  Enrolment,
  PaginatedData,
  PriceBreakdown,
  PublicBatchSummary,
  PublicCourseDetail,
  PublicCourseListItem,
  Student,
  Testimonial,
  Trainer,
} from "@/types/api";

export interface PublicCoursesQuery {
  search?: string;
  offering_type?: string;
  audience?: string;
  category_id?: string;
  category_slug?: string;
  learning_mode?: string;
  level?: string;
  featured?: boolean;
  sort?: string;
  page?: number;
  per_page?: number;
}

function toQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") {
      sp.set(k, String(v));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const publicService = {
  async listCategories(): Promise<CourseCategory[]> {
    try {
      const res = await apiRequest<CourseCategory[]>("/categories", {
        tags: ["courses"],
        revalidate: 60,
      });
      return res.data;
    } catch {
      return [];
    }
  },

  async listCourses(query: PublicCoursesQuery = {}): Promise<PaginatedData<PublicCourseListItem>> {
    try {
      const qs = toQueryString({ ...query });
      const res = await apiRequest<PaginatedData<PublicCourseListItem>>(`/courses${qs}`, {
        tags: ["courses", "batches"],
        revalidate: 30,
      });
      return res.data;
    } catch {
      return {
        items: [],
        pagination: { page: 1, per_page: 20, total: 0, total_pages: 1 },
      };
    }
  },

  async getCourse(idOrSlug: string): Promise<PublicCourseDetail | null> {
    try {
      const res = await apiRequest<PublicCourseDetail>(`/courses/${encodeURIComponent(idOrSlug)}`, {
        tags: ["courses", "batches", "trainers"],
        revalidate: 30,
      });
      return res.data;
    } catch {
      return null;
    }
  },

  async listCourseBatches(courseId: string): Promise<PublicBatchSummary[]> {
    const res = await apiRequest<PublicBatchSummary[]>(`/courses/${courseId}/batches`, {
      tags: ["batches"],
      revalidate: 30,
    });
    return res.data;
  },

  async listTrainers(): Promise<Trainer[]> {
    try {
      const res = await apiRequest<Trainer[]>("/trainers", {
        tags: ["trainers"],
        revalidate: 60,
      });
      return res.data;
    } catch {
      return [];
    }
  },

  async listTestimonials(): Promise<Testimonial[]> {
    try {
      const res = await apiRequest<Testimonial[]>("/testimonials", {
        tags: ["testimonials", "cms"],
        revalidate: 60,
      });
      return res.data;
    } catch {
      return [];
    }
  },

  async getCmsPage(slug: string): Promise<CmsPageWithSections | null> {
    try {
      const res = await apiRequest<CmsPageWithSections>(`/cms/pages/${encodeURIComponent(slug)}`, {
        tags: ["cms"],
        revalidate: 30,
      });
      return res.data;
    } catch {
      return null;
    }
  },

  async previewPrice(payload: {
    course_id: string;
    batch_id?: string;
    coupon_code?: string;
  }): Promise<PriceBreakdown> {
    const res = await apiRequest<PriceBreakdown>("/pricing/preview", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async submitEnquiry(payload: {
    student_name: string;
    email: string;
    phone: string;
    audience_type: string;
    interested_course_id?: string;
    preferred_batch_id?: string;
    message?: string;
    source?: string;
  }) {
    return apiRequest<Enquiry>("/enquiries", {
      method: "POST",
      body: payload,
    });
  },

  async submitEnrolment(payload: {
    full_name: string;
    email: string;
    phone: string;
    audience_type: string;
    city?: string;
    organization_or_college?: string;
    batch_id: string;
    coupon_code?: string;
    payment_plan?: string;
    notes?: string;
  }) {
    return apiRequest<{
      enrolment: Enrolment;
      student: Student;
      pricing: PriceBreakdown;
    }>("/enrolments", {
      method: "POST",
      body: payload,
    });
  },
};
