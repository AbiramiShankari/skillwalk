"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Send } from "lucide-react";
import { publicService } from "@/services/public.service";
import { useToast } from "@/components/ui/ToastProvider";
import type { PublicBatchSummary, PublicCourseListItem } from "@/types/api";

const enquirySchema = z.object({
  student_name: z.string().min(2, "Please enter your full name"),
  email: z.string().email("Please enter a valid email address"),
  phone: z.string().regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),
  audience_type: z.enum(["students", "graduates", "professionals", "other"]),
  interested_course_id: z.string().optional(),
  preferred_batch_id: z.string().optional(),
  message: z.string().max(1500).optional(),
});

type EnquiryFormValues = z.infer<typeof enquirySchema>;

interface EnquiryFormProps {
  defaultAudience?: "students" | "graduates" | "professionals" | "other";
  defaultCourseId?: string;
  defaultBatchId?: string;
  courses?: PublicCourseListItem[];
  batches?: PublicBatchSummary[];
  source?: string;
  title?: string;
  subtitle?: string;
}

export function EnquiryForm({
  defaultAudience = "students",
  defaultCourseId,
  defaultBatchId,
  courses = [],
  batches = [],
  source = "website",
  title = "Request Program Guidance",
  subtitle = "Share your goals and our admissions advisors will walk you through curriculum, batch timings, and fee options.",
}: EnquiryFormProps) {
  const { pushToast } = useToast();
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EnquiryFormValues>({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      audience_type: defaultAudience,
      interested_course_id: defaultCourseId || "",
      preferred_batch_id: defaultBatchId || "",
    },
  });

  const onSubmit = async (values: EnquiryFormValues) => {
    try {
      await publicService.submitEnquiry({
        student_name: values.student_name,
        email: values.email,
        phone: values.phone,
        audience_type: values.audience_type,
        interested_course_id: values.interested_course_id || undefined,
        preferred_batch_id: values.preferred_batch_id || undefined,
        message: values.message || undefined,
        source,
      });
      setSubmitted(true);
      reset();
      pushToast({
        type: "success",
        title: "Enquiry received",
        description: "Our admissions advisor will contact you shortly.",
      });
    } catch (err) {
      pushToast({
        type: "error",
        title: "Could not submit enquiry",
        description: err instanceof Error ? err.message : "Please try again.",
      });
    }
  };

  if (submitted) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <h3 className="mt-3 text-xl font-extrabold text-brand-ink">
          Enquiry Submitted Successfully
        </h3>
        <p className="mt-2 text-sm text-brand-muted">
          Thank you for reaching out to Skillwalk. A learning advisor will review your profile and connect with you shortly.
        </p>
        <button
          type="button"
          onClick={() => setSubmitted(false)}
          className="sw-btn-navy mt-5"
        >
          Send Another Enquiry
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-2xl border border-brand-border bg-white p-6 shadow-editorial sm:p-8"
    >
      <h3 className="text-2xl font-extrabold text-brand-navy">{title}</h3>
      <p className="mt-1.5 text-sm text-brand-muted">{subtitle}</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="sw-label">Full Name *</label>
          <input
            type="text"
            placeholder="e.g. Aarav Nair"
            className="sw-input"
            {...register("student_name")}
          />
          {errors.student_name && (
            <p className="mt-1 text-xs font-semibold text-rose-600">
              {errors.student_name.message}
            </p>
          )}
        </div>

        <div>
          <label className="sw-label">Email Address *</label>
          <input
            type="email"
            placeholder="you@example.com"
            className="sw-input"
            {...register("email")}
          />
          {errors.email && (
            <p className="mt-1 text-xs font-semibold text-rose-600">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label className="sw-label">Phone Number *</label>
          <input
            type="tel"
            inputMode="numeric"
            maxLength={10}
            pattern="[0-9]{10}"
            placeholder="10-digit mobile number"
            className="sw-input"
            {...register("phone", {
              onChange: (e) => {
                e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
              },
            })}
          />
          {errors.phone && (
            <p className="mt-1 text-xs font-semibold text-rose-600">
              {errors.phone.message}
            </p>
          )}
        </div>

        <div>
          <label className="sw-label">Current Profile *</label>
          <select className="sw-input" {...register("audience_type")}>
            <option value="students">College / University Student</option>
            <option value="graduates">Recent Graduate</option>
            <option value="professionals">Working Professional</option>
            <option value="other">Other / Corporate</option>
          </select>
        </div>

        {courses.length > 0 && (
          <div className="sm:col-span-2">
            <label className="sw-label">Interested Course</label>
            <select className="sw-input" {...register("interested_course_id")}>
              <option value="">Not sure yet — recommend a program</option>
              {courses.map((item) => (
                <option key={item.course.id} value={item.course.id}>
                  {item.course.name} ({item.course.duration_label})
                </option>
              ))}
            </select>
          </div>
        )}

        {batches.length > 0 && (
          <div className="sm:col-span-2">
            <label className="sw-label">Preferred Batch</label>
            <select className="sw-input" {...register("preferred_batch_id")}>
              <option value="">Any upcoming batch</option>
              {batches.map((b) => (
                <option key={b.batch.id} value={b.batch.id}>
                  {b.batch.name} ({b.batch.batch_code})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="sm:col-span-2">
          <label className="sw-label">Questions or Career Goals</label>
          <textarea
            rows={3}
            placeholder="Tell us what skills you want to build or preferred batch schedule..."
            className="sw-input"
            {...register("message")}
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="sw-btn-primary mt-6 w-full py-3"
      >
        <Send className="h-4 w-4" />
        {isSubmitting ? "Submitting..." : "Submit Enquiry"}
      </button>
    </form>
  );
}
