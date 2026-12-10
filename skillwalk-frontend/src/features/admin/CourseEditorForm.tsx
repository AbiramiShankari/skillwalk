"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Save, ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Course, CourseCategory } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { useToast } from "@/components/ui/ToastProvider";

const courseSchema = z.object({
  category_id: z.string().optional(),
  offering_type: z.enum(["workshop", "course", "cohort", "webinar"]).default("course"),
  name: z.string().min(3, "Course name is required"),
  slug: z.string().optional(),
  short_description: z.string().min(10, "Short description must be at least 10 chars"),
  full_description: z.string().min(20, "Full description must be at least 20 chars"),
  target_audience: z.enum(["students", "graduates", "professionals", "all"]),
  level: z.enum(["beginner", "intermediate", "advanced", "all_levels"]),
  duration_label: z.string().min(2, "Duration label is required"),
  duration_hours: z.coerce.number().min(0),
  learning_mode: z.enum(["online", "offline", "hybrid"]),
  language: z.string().min(2),
  thumbnail_url: z.string().optional(),
  banner_url: z.string().optional(),
  learning_outcomes_text: z.string().optional(),
  prerequisites_text: z.string().optional(),
  eligibility: z.string().optional(),
  certificate_available: z.boolean(),
  is_featured: z.boolean(),
  status: z.enum(["draft", "published", "archived"]),
  seo_title: z.string().optional(),
  seo_description: z.string().optional(),
  standard_price: z.coerce.number().min(0),
  discount_amount: z.coerce.number().min(0),
  discount_percentage: z.coerce.number().min(0).max(100),
  registration_fee: z.coerce.number().min(0),
  currency: z.string().min(3),
  tax_rate: z.coerce.number().min(0).max(100),
  offer_title: z.string().optional(),
  offer_valid_until: z.string().optional(),
  installment_summary: z.string().optional(),
});

type CourseFormValues = z.infer<typeof courseSchema>;

export function CourseEditorForm({ existing }: { existing?: Course }) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [categories, setCategories] = useState<CourseCategory[]>([]);

  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [savingCat, setSavingCat] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  useEffect(() => {
    adminService
      .listCategories()
      .then((res) => setCategories(res.data))
      .catch(() => {});
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CourseFormValues>({
    resolver: zodResolver(courseSchema),
    defaultValues: existing
      ? {
          category_id: existing.category_id || "",
          offering_type: existing.offering_type || "course",
          name: existing.name,
          slug: existing.slug,
          short_description: existing.short_description,
          full_description: existing.full_description,
          target_audience: existing.target_audience,
          level: existing.level,
          duration_label: existing.duration_label,
          duration_hours: existing.duration_hours,
          learning_mode: existing.learning_mode,
          language: existing.language,
          thumbnail_url: existing.thumbnail_url || "",
          banner_url: existing.banner_url || "",
          learning_outcomes_text: (existing.learning_outcomes || []).join("\n"),
          prerequisites_text: (existing.prerequisites || []).join("\n"),
          eligibility: existing.eligibility || "",
          certificate_available: existing.certificate_available,
          is_featured: existing.is_featured,
          status: existing.status,
          seo_title: existing.seo_title || "",
          seo_description: existing.seo_description || "",
          standard_price: Number.parseFloat(existing.standard_price),
          discount_amount: Number.parseFloat(existing.discount_amount),
          discount_percentage: Number.parseFloat(existing.discount_percentage),
          registration_fee: Number.parseFloat(existing.registration_fee),
          currency: existing.currency,
          tax_rate: Number.parseFloat(existing.tax_rate),
          offer_title: existing.offer_title || "",
          offer_valid_until: existing.offer_valid_until
            ? existing.offer_valid_until.slice(0, 16)
            : "",
          installment_summary:
            existing.installment_options?.[0]?.label || "2 Monthly Installments",
        }
      : {
          target_audience: "graduates",
          level: "intermediate",
          learning_mode: "hybrid",
          language: "English",
          duration_hours: 120,
          certificate_available: true,
          is_featured: false,
          status: "draft",
          standard_price: 25000,
          discount_amount: 0,
          discount_percentage: 0,
          registration_fee: 1000,
          currency: "INR",
          tax_rate: 18,
          installment_summary: "2 Monthly Installments",
        },
  });

  const onSubmit = async (values: CourseFormValues) => {
    const splitLines = (raw?: string) =>
      (raw || "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

    const payload = {
      category_id: values.category_id || null,
      offering_type: values.offering_type || "course",
      name: values.name,
      slug: values.slug || null,
      short_description: values.short_description,
      full_description: values.full_description,
      target_audience: values.target_audience,
      level: values.level,
      duration_label: values.duration_label,
      duration_hours: values.duration_hours,
      learning_mode: values.learning_mode,
      language: values.language,
      thumbnail_url: values.thumbnail_url || null,
      banner_url: values.banner_url || null,
      learning_outcomes: splitLines(values.learning_outcomes_text),
      prerequisites: splitLines(values.prerequisites_text),
      eligibility: values.eligibility || null,
      certificate_available: values.certificate_available,
      is_featured: values.is_featured,
      status: values.status,
      seo_title: values.seo_title || null,
      seo_description: values.seo_description || null,
      standard_price: values.standard_price,
      discount_amount: values.discount_amount,
      discount_percentage: values.discount_percentage,
      registration_fee: values.registration_fee,
      currency: values.currency,
      tax_rate: values.tax_rate,
      offer_title: values.offer_title || null,
      offer_valid_until: values.offer_valid_until
        ? new Date(values.offer_valid_until).toISOString()
        : null,
      installment_options: values.installment_summary
        ? [{ label: values.installment_summary, installments: 2 }]
        : [],
    };

    try {
      if (existing) {
        await adminService.updateCourse(existing.id, payload);
        pushToast({ type: "success", title: "Course updated" });
      } else {
        const res = await adminService.createCourse(payload);
        pushToast({ type: "success", title: "Course created" });
        router.push(`/admin/courses/${res.data.id}`);
      }
      router.refresh();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Save failed",
        description: err instanceof Error ? err.message : "Check form inputs",
      });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/admin/courses" className="sw-btn-outline">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <h1 className="text-2xl font-extrabold text-brand-ink">
            {existing ? `Edit Course: ${existing.name}` : "Create New Course"}
          </h1>
        </div>
        <button type="submit" disabled={isSubmitting} className="sw-btn-primary">
          <Save className="h-4 w-4" />
          {isSubmitting ? "Saving..." : existing ? "Save Changes" : "Create Course"}
        </button>
      </div>

      {/* Basic Details */}
      <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-extrabold text-brand-navy">Course Details</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="sw-label">Course Name *</label>
            <input type="text" className="sw-input" {...register("name")} />
            {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}
          </div>
          <div>
            <label className="sw-label">Unique Slug (auto if blank)</label>
            <input type="text" className="sw-input" {...register("slug")} />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="sw-label">Category</label>
              <button
                type="button"
                onClick={() => {
                  setCatError(null);
                  setShowAddCat((v) => !v);
                }}
                className="text-xs font-bold text-brand-navy hover:underline"
              >
                + Add Category
              </button>
            </div>
            <select className="sw-input" {...register("category_id")}>
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {showAddCat && (
              <div className="mt-2 space-y-2 rounded-xl border border-brand-border bg-brand-light p-3">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category Name *"
                  className="sw-input"
                />
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Description (optional)"
                  className="sw-input"
                />
                {catError && <p className="text-xs font-semibold text-rose-600">{catError}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddCat(false)}
                    className="sw-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingCat}
                    onClick={async () => {
                      const trimmed = newCatName.trim();
                      if (!trimmed) {
                        setCatError("Category name is required");
                        return;
                      }
                      if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
                        setCatError("Category already exists");
                        return;
                      }
                      setSavingCat(true);
                      setCatError(null);
                      try {
                        const res = await adminService.createCategory({
                          name: trimmed,
                          description: newCatDesc.trim() || undefined,
                        });
                        const created = res.data;
                        setCategories((prev) => [...prev, created]);
                        setValue("category_id", created.id);
                        setNewCatName("");
                        setNewCatDesc("");
                        setShowAddCat(false);
                        pushToast({ type: "success", title: "Category added", description: created.name });
                      } catch (err) {
                        setCatError(err instanceof Error ? err.message : "Failed to create category");
                      } finally {
                        setSavingCat(false);
                      }
                    }}
                    className="sw-btn-primary px-3 py-1.5 text-xs"
                  >
                    {savingCat ? "Saving..." : "Save Category"}
                  </button>
                </div>
              </div>
            )}
          </div>
          <div>
            <label className="sw-label">Offering Type *</label>
            <select className="sw-input" {...register("offering_type")}>
              <option value="course">Course</option>
              <option value="workshop">Workshop</option>
              <option value="cohort">Cohort</option>
              <option value="webinar">Webinar</option>
            </select>
          </div>
          <div>
            <label className="sw-label">Target Audience</label>
            <select className="sw-input" {...register("target_audience")}>
              <option value="students">Students</option>
              <option value="graduates">Graduates</option>
              <option value="professionals">Professionals</option>
              <option value="all">All Audiences</option>
            </select>
          </div>
          <div>
            <label className="sw-label">Course Level</label>
            <select className="sw-input" {...register("level")}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
              <option value="all_levels">All Levels</option>
            </select>
          </div>
          <div>
            <label className="sw-label">Learning Mode</label>
            <select className="sw-input" {...register("learning_mode")}>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </div>
          <div>
            <label className="sw-label">Duration Label *</label>
            <input type="text" placeholder="e.g. 12 Weeks" className="sw-input" {...register("duration_label")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="sw-label">Total Hours</label>
              <input type="number" className="sw-input" {...register("duration_hours")} />
            </div>
            <div>
              <label className="sw-label">Language</label>
              <input type="text" className="sw-input" {...register("language")} />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="sw-label">Short Description *</label>
            <textarea rows={2} className="sw-input" {...register("short_description")} />
            {errors.short_description && (
              <p className="mt-1 text-xs text-rose-600">{errors.short_description.message}</p>
            )}
          </div>
          <div className="md:col-span-2">
            <label className="sw-label">Full Description *</label>
            <textarea rows={5} className="sw-input" {...register("full_description")} />
            {errors.full_description && (
              <p className="mt-1 text-xs text-rose-600">{errors.full_description.message}</p>
            )}
          </div>
        </div>
      </div>

      {/* Outcomes, Prerequisites & Media */}
      <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-extrabold text-brand-navy">Outcomes, Eligibility & Media</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="sw-label">Learning Outcomes (one per line)</label>
            <textarea rows={4} className="sw-input" {...register("learning_outcomes_text")} />
          </div>
          <div>
            <label className="sw-label">Prerequisites (one per line)</label>
            <textarea rows={4} className="sw-input" {...register("prerequisites_text")} />
          </div>
          <div className="md:col-span-2">
            <label className="sw-label">Eligibility Summary</label>
            <input type="text" className="sw-input" {...register("eligibility")} />
          </div>
          <FileUploadField
            label="Course Thumbnail"
            folder="courses"
            value={watch("thumbnail_url")}
            onChange={(url) => setValue("thumbnail_url", url)}
          />
          <FileUploadField
            label="Promotional Banner"
            folder="courses"
            value={watch("banner_url")}
            onChange={(url) => setValue("banner_url", url)}
          />
        </div>
        <div className="flex flex-wrap gap-6 pt-2 text-sm font-semibold">
          <label className="flex items-center gap-2">
            <input type="checkbox" {...register("certificate_available")} className="h-4 w-4 rounded" />
            Certificate Available
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" {...register("is_featured")} className="h-4 w-4 rounded" />
            Featured on Homepage
          </label>
        </div>
      </div>

      {/* Pricing & Offers */}
      <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-extrabold text-brand-navy">Standard Pricing & Offers</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="sw-label">Standard Price</label>
            <input type="number" step="0.01" className="sw-input" {...register("standard_price")} />
          </div>
          <div>
            <label className="sw-label">Flat Discount Amount</label>
            <input type="number" step="0.01" className="sw-input" {...register("discount_amount")} />
          </div>
          <div>
            <label className="sw-label">Discount Percentage (%)</label>
            <input type="number" step="0.01" className="sw-input" {...register("discount_percentage")} />
          </div>
          <div>
            <label className="sw-label">Registration Fee</label>
            <input type="number" step="0.01" className="sw-input" {...register("registration_fee")} />
          </div>
          <div>
            <label className="sw-label">Currency</label>
            <input type="text" className="sw-input" {...register("currency")} />
          </div>
          <div>
            <label className="sw-label">Tax Rate (%)</label>
            <input type="number" step="0.01" className="sw-input" {...register("tax_rate")} />
          </div>
          <div>
            <label className="sw-label">Promotional Offer Title</label>
            <input type="text" placeholder="e.g. Summer Cohort Grant" className="sw-input" {...register("offer_title")} />
          </div>
          <div>
            <label className="sw-label">Offer Valid Until</label>
            <input type="datetime-local" className="sw-input" {...register("offer_valid_until")} />
          </div>
          <div>
            <label className="sw-label">Installment Option Label</label>
            <input type="text" className="sw-input" {...register("installment_summary")} />
          </div>
        </div>
      </div>

      {/* SEO & Publication */}
      <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-extrabold text-brand-navy">SEO & Publication</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="sw-label">Publication Status</label>
            <select className="sw-input" {...register("status")}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div>
            <label className="sw-label">SEO Title</label>
            <input type="text" className="sw-input" {...register("seo_title")} />
          </div>
          <div className="md:col-span-2">
            <label className="sw-label">SEO Meta Description</label>
            <textarea rows={2} className="sw-input" {...register("seo_description")} />
          </div>
        </div>
      </div>
    </form>
  );
}
