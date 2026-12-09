"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Save } from "lucide-react";
import type { BatchDetail, Course, TrainerDetail } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/components/ui/ToastProvider";

const batchSchema = z.object({
  course_id: z.string().min(1, "Select a course"),
  name: z.string().min(2, "Batch name is required"),
  batch_code: z.string().min(2, "Batch code is required"),
  start_date: z.string().min(1, "Start date is required"),
  end_date: z.string().min(1, "End date is required"),
  registration_open_date: z.string().optional(),
  registration_close_date: z.string().optional(),
  class_start_time: z.string().min(1, "Class start time is required"),
  class_end_time: z.string().min(1, "Class end time is required"),
  timezone: z.string().min(2),
  duration_label: z.string().min(2),
  learning_mode: z.enum(["online", "offline", "hybrid"]),
  venue_details: z.string().optional(),
  meeting_url: z.string().optional(),
  max_capacity: z.coerce.number().min(1).max(5000),
  status: z.enum([
    "draft",
    "upcoming",
    "registration_open",
    "filling_fast",
    "full",
    "ongoing",
    "completed",
    "cancelled",
  ]),
  registration_status: z.enum(["not_opened", "open", "closing_soon", "closed"]),
  batch_fee: z.string().optional(),
  discount_amount: z.coerce.number().min(0),
  discount_percentage: z.coerce.number().min(0).max(100),
  early_bird_price: z.string().optional(),
  early_bird_valid_until: z.string().optional(),
  registration_fee: z.string().optional(),
  tax_rate: z.string().optional(),
  currency: z.string().optional(),
  offer_title: z.string().optional(),
});

type BatchFormValues = z.infer<typeof batchSchema>;

const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function BatchEditorForm({ existing }: { existing?: BatchDetail }) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [trainers, setTrainers] = useState<TrainerDetail[]>([]);
  const [selectedDays, setSelectedDays] = useState<string[]>(
    existing?.batch.days_of_week || ["Mon", "Wed", "Fri"],
  );
  const [selectedTrainers, setSelectedTrainers] = useState<string[]>(
    existing?.trainers.map((t) => t.id) || [],
  );

  useEffect(() => {
    Promise.all([
      adminService.listCourses({ per_page: 100 }),
      adminService.listTrainers({ per_page: 100 }),
    ])
      .then(([cRes, tRes]) => {
        setCourses(cRes.data.items);
        setTrainers(tRes.data.items);
      })
      .catch(() => {});
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BatchFormValues>({
    resolver: zodResolver(batchSchema),
    defaultValues: existing
      ? {
          course_id: existing.batch.course_id,
          name: existing.batch.name,
          batch_code: existing.batch.batch_code,
          start_date: existing.batch.start_date,
          end_date: existing.batch.end_date,
          registration_open_date: existing.batch.registration_open_date || "",
          registration_close_date: existing.batch.registration_close_date || "",
          class_start_time: existing.batch.class_start_time.slice(0, 5),
          class_end_time: existing.batch.class_end_time.slice(0, 5),
          timezone: existing.batch.timezone,
          duration_label: existing.batch.duration_label,
          learning_mode: existing.batch.learning_mode,
          venue_details: existing.batch.venue_details || "",
          meeting_url: existing.batch.meeting_url || "",
          max_capacity: existing.batch.max_capacity,
          status: existing.batch.status,
          registration_status: existing.batch.registration_status,
          batch_fee: existing.batch.batch_fee || "",
          discount_amount: Number.parseFloat(existing.batch.discount_amount),
          discount_percentage: Number.parseFloat(existing.batch.discount_percentage),
          early_bird_price: existing.batch.early_bird_price || "",
          early_bird_valid_until: existing.batch.early_bird_valid_until
            ? existing.batch.early_bird_valid_until.slice(0, 16)
            : "",
          registration_fee: existing.batch.registration_fee || "",
          tax_rate: existing.batch.tax_rate || "",
          currency: existing.batch.currency || "",
          offer_title: existing.batch.offer_title || "",
        }
      : {
          timezone: "Asia/Kolkata",
          class_start_time: "19:00",
          class_end_time: "21:00",
          duration_label: "12 Weeks",
          learning_mode: "hybrid",
          max_capacity: 30,
          status: "registration_open",
          registration_status: "open",
          discount_amount: 0,
          discount_percentage: 0,
        },
  });

  const toggleDay = (d: string) => {
    setSelectedDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d],
    );
  };

  const toggleTrainer = (id: string) => {
    setSelectedTrainers((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const normalizeTime = (t: string) => (t.length === 5 ? `${t}:00` : t);
  const toOptNum = (v?: string) => (v && v.trim() !== "" ? Number.parseFloat(v) : null);

  const onSubmit = async (values: BatchFormValues) => {
    const payload = {
      course_id: values.course_id,
      name: values.name,
      batch_code: values.batch_code.toUpperCase(),
      start_date: values.start_date,
      end_date: values.end_date,
      registration_open_date: values.registration_open_date || null,
      registration_close_date: values.registration_close_date || null,
      class_start_time: normalizeTime(values.class_start_time),
      class_end_time: normalizeTime(values.class_end_time),
      timezone: values.timezone,
      days_of_week: selectedDays,
      duration_label: values.duration_label,
      learning_mode: values.learning_mode,
      venue_details: values.venue_details || null,
      meeting_url: values.meeting_url || null,
      max_capacity: values.max_capacity,
      status: values.status,
      registration_status: values.registration_status,
      batch_fee: toOptNum(values.batch_fee),
      discount_amount: values.discount_amount,
      discount_percentage: values.discount_percentage,
      early_bird_price: toOptNum(values.early_bird_price),
      early_bird_valid_until: values.early_bird_valid_until
        ? new Date(values.early_bird_valid_until).toISOString()
        : null,
      registration_fee: toOptNum(values.registration_fee),
      tax_rate: toOptNum(values.tax_rate),
      currency: values.currency || null,
      offer_title: values.offer_title || null,
      trainer_ids: selectedTrainers,
    };

    try {
      if (existing) {
        await adminService.updateBatch(existing.batch.id, payload);
        pushToast({ type: "success", title: "Batch updated" });
      } else {
        const res = await adminService.createBatch(payload);
        pushToast({ type: "success", title: "Batch created" });
        router.push(`/admin/batches/${res.data.batch.id}`);
      }
      router.refresh();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Failed to save batch",
        description: err instanceof Error ? err.message : "Check batch fields",
      });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/admin/batches" className="sw-btn-outline">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <h1 className="text-2xl font-extrabold text-brand-ink">
            {existing ? `Edit Batch: ${existing.batch.batch_code}` : "Create New Batch"}
          </h1>
        </div>
        <button type="submit" disabled={isSubmitting} className="sw-btn-primary">
          <Save className="h-4 w-4" />
          {isSubmitting ? "Saving..." : existing ? "Save Changes" : "Create Batch"}
        </button>
      </div>

      <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-extrabold text-brand-navy">Batch Schedule & Capacity</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="sw-label">Course *</label>
            <select className="sw-input" {...register("course_id")}>
              <option value="">Select course...</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.status})
                </option>
              ))}
            </select>
            {errors.course_id && (
              <p className="mt-1 text-xs text-rose-600">{errors.course_id.message}</p>
            )}
          </div>
          <div>
            <label className="sw-label">Batch Code *</label>
            <input type="text" placeholder="SW-FS-JAN26" className="sw-input uppercase" {...register("batch_code")} />
            {errors.batch_code && (
              <p className="mt-1 text-xs text-rose-600">{errors.batch_code.message}</p>
            )}
          </div>
          <div>
            <label className="sw-label">Batch Name *</label>
            <input type="text" placeholder="Weekday Evening Cohort" className="sw-input" {...register("name")} />
          </div>
          <div>
            <label className="sw-label">Start Date *</label>
            <input type="date" className="sw-input" {...register("start_date")} />
          </div>
          <div>
            <label className="sw-label">End Date *</label>
            <input type="date" className="sw-input" {...register("end_date")} />
          </div>
          <div>
            <label className="sw-label">Reg. Opens</label>
            <input type="date" className="sw-input" {...register("registration_open_date")} />
          </div>
          <div>
            <label className="sw-label">Reg. Closes</label>
            <input type="date" className="sw-input" {...register("registration_close_date")} />
          </div>
          <div>
            <label className="sw-label">Duration Label</label>
            <input type="text" className="sw-input" {...register("duration_label")} />
          </div>
          <div>
            <label className="sw-label">Class Start Time *</label>
            <input type="time" className="sw-input" {...register("class_start_time")} />
          </div>
          <div>
            <label className="sw-label">Class End Time *</label>
            <input type="time" className="sw-input" {...register("class_end_time")} />
          </div>
          <div>
            <label className="sw-label">Time Zone</label>
            <input type="text" className="sw-input" {...register("timezone")} />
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
            <label className="sw-label">Maximum Capacity *</label>
            <input type="number" className="sw-input" {...register("max_capacity")} />
          </div>
          <div>
            <label className="sw-label">Batch Status</label>
            <select className="sw-input" {...register("status")}>
              <option value="draft">Draft</option>
              <option value="upcoming">Upcoming</option>
              <option value="registration_open">Registration Open</option>
              <option value="filling_fast">Filling Fast</option>
              <option value="full">Full</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label className="sw-label">Registration Status</label>
            <select className="sw-input" {...register("registration_status")}>
              <option value="not_opened">Not Opened</option>
              <option value="open">Open</option>
              <option value="closing_soon">Closing Soon</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div>
            <label className="sw-label">Venue Details</label>
            <input type="text" className="sw-input" {...register("venue_details")} />
          </div>
          <div>
            <label className="sw-label">Live Meeting Link</label>
            <input type="text" className="sw-input" {...register("meeting_url")} />
          </div>
        </div>

        <div className="pt-2">
          <label className="sw-label">Days of the Week</label>
          <div className="flex flex-wrap gap-2">
            {WEEK_DAYS.map((day) => {
              const active = selectedDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-brand-navy text-white"
                      : "border border-brand-border bg-white text-brand-ink"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Batch Pricing Overrides */}
      <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-extrabold text-brand-navy">
          Batch-Specific Pricing & Early-Bird Overrides (Optional)
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="sw-label">Batch Fee Override</label>
            <input type="number" step="0.01" placeholder="Inherits course fee" className="sw-input" {...register("batch_fee")} />
          </div>
          <div>
            <label className="sw-label">Early-Bird Price</label>
            <input type="number" step="0.01" className="sw-input" {...register("early_bird_price")} />
          </div>
          <div>
            <label className="sw-label">Early-Bird Valid Until</label>
            <input type="datetime-local" className="sw-input" {...register("early_bird_valid_until")} />
          </div>
          <div>
            <label className="sw-label">Discount Amount</label>
            <input type="number" step="0.01" className="sw-input" {...register("discount_amount")} />
          </div>
          <div>
            <label className="sw-label">Discount %</label>
            <input type="number" step="0.01" className="sw-input" {...register("discount_percentage")} />
          </div>
          <div>
            <label className="sw-label">Offer Title</label>
            <input type="text" className="sw-input" {...register("offer_title")} />
          </div>
        </div>
      </div>

      {/* Assign Trainers */}
      <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-3">
        <h2 className="text-lg font-extrabold text-brand-navy">Assigned Trainers</h2>
        {trainers.length === 0 ? (
          <p className="text-sm text-brand-muted">
            No trainers added yet. Add trainers under Trainers first.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
            {trainers.map((item) => {
              const checked = selectedTrainers.includes(item.trainer.id);
              return (
                <label
                  key={item.trainer.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${
                    checked
                      ? "border-brand-navy bg-brand-light font-bold"
                      : "border-brand-border bg-white"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTrainer(item.trainer.id)}
                    className="h-4 w-4"
                  />
                  <div>
                    <p>{item.trainer.full_name}</p>
                    <p className="text-xs font-normal text-brand-muted">{item.trainer.headline}</p>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </form>
  );
}
