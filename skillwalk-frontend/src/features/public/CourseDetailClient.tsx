"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Globe,
  MapPin,
  Monitor,
  Tag,
  Users,
  X,
} from "lucide-react";
import type { PriceBreakdown, PublicBatchSummary, PublicCourseDetail } from "@/types/api";
import { formatDate, formatMoney, formatTime, humanizeEnum } from "@/lib/format";
import { publicService } from "@/services/public.service";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { useToast } from "@/components/ui/ToastProvider";

const enrolmentSchema = z.object({
  full_name: z.string().min(2, "Full name is required"),
  email: z.string().email("Valid email address is required"),
  phone: z.string().regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),
  audience_type: z.enum(["students", "graduates", "professionals"]),
  city: z.string().optional(),
  organization_or_college: z.string().optional(),
  payment_plan: z.enum(["full", "installment"]),
  notes: z.string().optional(),
});

type EnrolmentFormValues = z.infer<typeof enrolmentSchema>;

export function CourseDetailClient({ detail }: { detail: PublicCourseDetail }) {
  const { course, category, pricing, batches, curriculum, trainers } = detail;
  const { pushToast } = useToast();

  const [openModuleId, setOpenModuleId] = useState<string | null>(
    curriculum[0]?.module.id ?? null,
  );
  const [selectedBatch, setSelectedBatch] = useState<PublicBatchSummary | null>(
    batches[0] ?? null,
  );
  const [enrolModalOpen, setEnrolModalOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [livePricing, setLivePricing] = useState<PriceBreakdown>(
    batches[0]?.pricing ?? pricing,
  );
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [confirmedEnrolmentNo, setConfirmedEnrolmentNo] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EnrolmentFormValues>({
    resolver: zodResolver(enrolmentSchema),
    defaultValues: {
      audience_type:
        course.target_audience === "all" ? "students" : course.target_audience,
      payment_plan: "full",
    },
  });

  const openEnrolForBatch = async (batch: PublicBatchSummary) => {
    setSelectedBatch(batch);
    setLivePricing(batch.pricing);
    setCouponInput("");
    setConfirmedEnrolmentNo(null);
    setEnrolModalOpen(true);
  };

  const handleApplyCoupon = async () => {
    if (!selectedBatch) return;
    setCheckingCoupon(true);
    try {
      const updated = await publicService.previewPrice({
        course_id: course.id,
        batch_id: selectedBatch.batch.id,
        coupon_code: couponInput.trim() || undefined,
      });
      setLivePricing(updated);
      pushToast({
        type: "success",
        title: updated.coupon_code ? `Coupon ${updated.coupon_code} applied` : "Pricing updated",
      });
    } catch (err) {
      pushToast({
        type: "error",
        title: "Coupon error",
        description: err instanceof Error ? err.message : "Could not apply coupon",
      });
    } finally {
      setCheckingCoupon(false);
    }
  };

  const onSubmitEnrolment = async (values: EnrolmentFormValues) => {
    if (!selectedBatch) return;
    try {
      const res = await publicService.submitEnrolment({
        ...values,
        batch_id: selectedBatch.batch.id,
        coupon_code: couponInput.trim() || undefined,
      });
      setConfirmedEnrolmentNo(res.data.enrolment.enrolment_number);
      setLivePricing(res.data.pricing);
      reset();
      pushToast({
        type: "success",
        title: "Seat Reserved!",
        description: `Enrolment ${res.data.enrolment.enrolment_number} confirmed.`,
      });
    } catch (err) {
      pushToast({
        type: "error",
        title: "Registration failed",
        description: err instanceof Error ? err.message : "Please try again",
      });
    }
  };

  const activePricing = selectedBatch?.pricing ?? pricing;
  const hasDiscount = Number.parseFloat(activePricing.course_or_batch_discount) > 0;

  return (
    <div className="bg-white">
      {/* Course Hero Banner */}
      <section className="bg-brand-navy py-14 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              {category && (
                <span className="rounded-full bg-brand-yellow px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                  {category.name}
                </span>
              )}
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white">
                {humanizeEnum(course.offering_type || "course")}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white">
                {humanizeEnum(course.target_audience)}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white">
                {humanizeEnum(course.level)}
              </span>
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
              {course.name}
            </h1>
            <p className="mt-4 max-w-3xl text-lg leading-relaxed text-white/85">
              {course.short_description}
            </p>

            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-2xl bg-white/10 p-3.5">
                <Clock className="h-4 w-4 text-brand-yellow" />
                <p className="mt-1.5 text-xs text-white/70">Duration</p>
                <p className="text-sm font-bold">{course.duration_label}</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3.5">
                <Monitor className="h-4 w-4 text-brand-yellow" />
                <p className="mt-1.5 text-xs text-white/70">Learning Mode</p>
                <p className="text-sm font-bold">{humanizeEnum(course.learning_mode)}</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3.5">
                <Globe className="h-4 w-4 text-brand-yellow" />
                <p className="mt-1.5 text-xs text-white/70">Language</p>
                <p className="text-sm font-bold">{course.language}</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3.5">
                <Award className="h-4 w-4 text-brand-yellow" />
                <p className="mt-1.5 text-xs text-white/70">Certificate</p>
                <p className="text-sm font-bold">
                  {course.certificate_available ? "Included" : "Completion"}
                </p>
              </div>
            </div>
          </div>

          {/* Pricing & CTA Card */}
          <div className="lg:col-span-4">
            <div className="rounded-2xl bg-white p-6 text-brand-ink shadow-editorial">
              {course.banner_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={course.banner_url}
                  alt={course.name}
                  className="mb-4 h-36 w-full rounded-xl object-cover"
                />
              )}
              <p className="text-xs font-extrabold uppercase tracking-wider text-brand-muted">
                Program Fee Overview
              </p>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="text-3xl font-extrabold text-brand-navy">
                  {formatMoney(activePricing.final_payable, activePricing.currency)}
                </span>
                {hasDiscount && (
                  <span className="text-sm font-semibold text-brand-muted line-through">
                    {formatMoney(activePricing.original_price, activePricing.currency)}
                  </span>
                )}
              </div>
              {activePricing.offer_label && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-yellow-soft px-2.5 py-0.5 text-xs font-bold text-brand-navy">
                  <Tag className="h-3 w-3" />
                  {activePricing.offer_label}
                </p>
              )}

              <dl className="mt-4 space-y-2 border-t border-brand-border pt-4 text-xs">
                <div className="flex justify-between">
                  <dt className="text-brand-muted">Program Fee</dt>
                  <dd className="font-bold">
                    {formatMoney(activePricing.discounted_price, activePricing.currency)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-brand-muted">Registration Fee</dt>
                  <dd className="font-bold">
                    {formatMoney(activePricing.registration_fee, activePricing.currency)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-brand-muted">Taxes ({activePricing.tax_rate}%)</dt>
                  <dd className="font-bold">
                    {formatMoney(activePricing.tax_amount, activePricing.currency)}
                  </dd>
                </div>
              </dl>

              {selectedBatch ? (
                <button
                  type="button"
                  disabled={selectedBatch.batch.available_seats <= 0 || selectedBatch.batch.registration_status === "closed"}
                  onClick={() => openEnrolForBatch(selectedBatch)}
                  className="sw-btn-primary mt-5 w-full py-3"
                >
                  {selectedBatch.batch.available_seats > 0 && selectedBatch.batch.registration_status !== "closed"
                    ? `Register for ${selectedBatch.batch.batch_code}`
                    : "Batch Full / Closed"}
                </button>
              ) : (
                <a href="#enquire" className="sw-btn-primary mt-5 w-full py-3">
                  Request Next Batch Notification
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="space-y-12 lg:col-span-8">
          {/* Overview */}
          <div>
            <h2 className="text-2xl font-extrabold text-brand-navy">Course Overview</h2>
            <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-brand-ink/90">
              {course.full_description}
            </p>
          </div>

          {/* Learning Outcomes */}
          {course.learning_outcomes.length > 0 && (
            <div className="rounded-2xl border border-brand-border bg-brand-light p-6 sm:p-8">
              <h2 className="text-xl font-extrabold text-brand-navy">
                What You Will Learn
              </h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {course.learning_outcomes.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 text-sm text-brand-ink">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-navy" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Eligibility & Prerequisites */}
          {(course.eligibility || course.prerequisites.length > 0) && (
            <div className="rounded-2xl border border-brand-border bg-white p-6">
              <h2 className="text-xl font-extrabold text-brand-navy">
                Eligibility & Prerequisites
              </h2>
              {course.eligibility && (
                <p className="mt-3 text-sm text-brand-ink">{course.eligibility}</p>
              )}
              {course.prerequisites.length > 0 && (
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-brand-muted">
                  {course.prerequisites.map((pre, i) => (
                    <li key={i}>{pre}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Curriculum */}
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-extrabold text-brand-navy">Curriculum</h2>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-muted">
                {curriculum.length} Modules
              </span>
            </div>
            {curriculum.length === 0 ? (
              <p className="mt-4 text-sm text-brand-muted">
                Detailed syllabus modules are being finalized by the academic team.
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {curriculum.map(({ module, lessons }, idx) => {
                  const isOpen = openModuleId === module.id;
                  return (
                    <div
                      key={module.id}
                      className="overflow-hidden rounded-2xl border border-brand-border bg-white"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenModuleId(isOpen ? null : module.id)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-brand-light/40"
                      >
                        <div>
                          <p className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                            Module {idx + 1}
                          </p>
                          <h3 className="mt-0.5 text-base font-bold text-brand-ink">
                            {module.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-brand-muted">
                            {lessons.length} lessons · {module.duration_minutes} mins
                          </span>
                          <ChevronDown
                            className={`h-5 w-5 text-brand-navy transition-transform ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </div>
                      </button>

                      {isOpen && (
                        <div className="border-t border-brand-border bg-brand-light/40 px-5 py-4">
                          {module.description && (
                            <p className="mb-4 text-sm text-brand-muted">{module.description}</p>
                          )}
                          <div className="space-y-2.5">
                            {lessons.map((lesson) => (
                              <div
                                key={lesson.id}
                                className="rounded-xl border border-brand-border bg-white p-3.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <BookOpen className="h-4 w-4 text-brand-navy" />
                                    <span className="text-sm font-bold text-brand-ink">
                                      {lesson.chapter_title ? `${lesson.chapter_title}: ` : ""}
                                      {lesson.title}
                                    </span>
                                  </div>
                                  <span className="text-xs font-semibold text-brand-muted">
                                    {lesson.duration_minutes} mins
                                  </span>
                                </div>
                                {lesson.topics.length > 0 && (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {lesson.topics.map((topic, tIdx) => (
                                      <span
                                        key={tIdx}
                                        className="rounded-md bg-brand-light px-2 py-0.5 text-xs font-medium text-brand-ink"
                                      >
                                        {topic}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {lesson.supporting_document_url && (
                                  <a
                                    href={lesson.supporting_document_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy hover:underline"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    {lesson.supporting_document_name || "Download Supporting Material"}
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Available Batches */}
          <div id="batches">
            <h2 className="text-2xl font-extrabold text-brand-navy">
              Available Batches & Schedules
            </h2>
            {batches.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-brand-border bg-brand-light p-6 text-sm text-brand-muted">
                No active batches are currently scheduled. Submit an enquiry below to get priority updates for the next cohort.
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                {batches.map((b) => {
                  const isSelected = selectedBatch?.batch.id === b.batch.id;
                  return (
                    <div
                      key={b.batch.id}
                      onClick={() => setSelectedBatch(b)}
                      className={`cursor-pointer rounded-2xl border p-5 transition ${
                        isSelected
                          ? "border-brand-navy bg-brand-light/70 shadow-card"
                          : "border-brand-border bg-white hover:border-brand-navy/40"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-brand-navy px-2 py-0.5 text-xs font-bold text-white">
                              {b.batch.batch_code}
                            </span>
                            <StatusBadge status={b.batch.status} />
                            <StatusBadge status={b.batch.registration_status} />
                          </div>
                          <h3 className="mt-2 text-lg font-extrabold text-brand-ink">
                            {b.batch.name}
                          </h3>
                        </div>

                        <div className="text-right">
                          <p className="text-xl font-extrabold text-brand-navy">
                            {formatMoney(b.pricing.final_payable, b.pricing.currency)}
                          </p>
                          {Number.parseFloat(b.pricing.course_or_batch_discount) > 0 && (
                            <p className="text-xs font-semibold text-brand-muted line-through">
                              {formatMoney(b.pricing.original_price, b.pricing.currency)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 grid gap-3 text-xs font-semibold text-brand-ink sm:grid-cols-4">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-brand-navy" />
                          <span>
                            {formatDate(b.batch.start_date)} – {formatDate(b.batch.end_date)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-brand-navy" />
                          <span>
                            {formatTime(b.batch.class_start_time)} – {formatTime(b.batch.class_end_time)} ({b.batch.timezone})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-brand-navy" />
                          <span>
                            {humanizeEnum(b.batch.learning_mode)}
                            {b.batch.venue_details ? ` · ${b.batch.venue_details}` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-brand-navy" />
                          <span>
                            {b.batch.available_seats} / {b.batch.max_capacity} seats available
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-brand-border pt-3">
                        <div className="text-xs text-brand-muted">
                          Days: <span className="font-bold text-brand-ink">{b.batch.days_of_week.join(", ") || "Scheduled"}</span>
                        </div>
                        <button
                          type="button"
                          disabled={b.batch.available_seats <= 0 || b.batch.registration_status === "closed"}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEnrolForBatch(b);
                          }}
                          className="sw-btn-primary px-4 py-2 text-xs"
                        >
                          {b.batch.available_seats > 0 && b.batch.registration_status !== "closed"
                            ? "Enrol in Batch"
                            : "Full / Closed"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Trainers */}
          {trainers.length > 0 && (
            <div>
              <h2 className="text-2xl font-extrabold text-brand-navy">
                Meet Your Trainers & Mentors
              </h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {trainers.map((t) => (
                  <div
                    key={t.id}
                    className="flex gap-4 rounded-2xl border border-brand-border bg-white p-5"
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-brand-navy text-white flex items-center justify-center font-extrabold">
                      {t.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={t.photo_url}
                          alt={t.full_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        t.full_name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div>
                      <h3 className="font-extrabold text-brand-ink">{t.full_name}</h3>
                      <p className="text-xs font-semibold text-brand-navy">{t.headline}</p>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-brand-muted">
                        {t.bio}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Enquiry */}
        <aside id="enquire" className="lg:col-span-4">
          <div className="sticky top-24">
            <EnquiryForm
              defaultCourseId={course.id}
              defaultBatchId={selectedBatch?.batch.id}
              batches={batches}
              source={`course:${course.slug}`}
              title="Have Questions About This Program?"
              subtitle="Ask about syllabus fit, instalment options, or upcoming cohort timings."
            />
          </div>
        </aside>
      </section>

      {/* Enrolment Modal */}
      {enrolModalOpen && selectedBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-ink/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-brand-border bg-white p-6 shadow-editorial sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                  {selectedBatch.batch.batch_code} · Seat Reservation
                </p>
                <h3 className="mt-1 text-2xl font-extrabold text-brand-ink">
                  Enrol in {course.name}
                </h3>
                <p className="text-sm text-brand-muted">{selectedBatch.batch.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEnrolModalOpen(false)}
                className="rounded-xl p-1.5 text-brand-muted hover:bg-brand-light"
                aria-label="Close registration modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {confirmedEnrolmentNo ? (
              <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h4 className="mt-3 text-xl font-extrabold text-brand-ink">
                  Registration Confirmed!
                </h4>
                <p className="mt-1 text-sm text-brand-muted">
                  Your enrolment reference number is{" "}
                  <span className="font-extrabold text-brand-navy">{confirmedEnrolmentNo}</span>.
                </p>
                <p className="mt-2 text-xs text-brand-muted">
                  Total Payable (server verified):{" "}
                  <span className="font-bold text-brand-ink">
                    {formatMoney(livePricing.final_payable, livePricing.currency)}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setEnrolModalOpen(false)}
                  className="sw-btn-navy mt-5"
                >
                  Done
                </button>
              </div>
            ) : (
              <>
                {/* Live Server-Side Price Summary + Coupon */}
                <div className="mt-5 rounded-2xl border border-brand-border bg-brand-light p-4">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Have a coupon code? (Optional)"
                      className="sw-input flex-1 bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={checkingCoupon}
                      className="sw-btn-navy shrink-0"
                    >
                      {checkingCoupon ? "Checking..." : "Apply Coupon"}
                    </button>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-brand-muted">Original Fee</span>
                      <span className="font-semibold">
                        {formatMoney(livePricing.original_price, livePricing.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-brand-muted">Batch / Offer Discount</span>
                      <span className="font-semibold text-emerald-700">
                        -{formatMoney(livePricing.course_or_batch_discount, livePricing.currency)}
                      </span>
                    </div>
                    {Number.parseFloat(livePricing.coupon_discount) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-brand-muted">Coupon ({livePricing.coupon_code})</span>
                        <span className="font-semibold text-emerald-700">
                          -{formatMoney(livePricing.coupon_discount, livePricing.currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-brand-muted">Registration + Tax ({livePricing.tax_rate}%)</span>
                      <span className="font-semibold">
                        {formatMoney(
                          Number.parseFloat(livePricing.registration_fee) +
                            Number.parseFloat(livePricing.tax_amount),
                          livePricing.currency,
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-brand-border pt-2 text-base font-extrabold text-brand-navy">
                      <span>Final Payable Amount</span>
                      <span>{formatMoney(livePricing.final_payable, livePricing.currency)}</span>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSubmit(onSubmitEnrolment)} className="mt-5 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="sw-label">Full Name *</label>
                      <input type="text" className="sw-input" {...register("full_name")} />
                      {errors.full_name && (
                        <p className="mt-1 text-xs text-rose-600">{errors.full_name.message}</p>
                      )}
                    </div>
                    <div>
                      <label className="sw-label">Email *</label>
                      <input type="email" className="sw-input" {...register("email")} />
                      {errors.email && (
                        <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
                      )}
                    </div>
                    <div>
                      <label className="sw-label">Phone *</label>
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
                        <p className="mt-1 text-xs text-rose-600">{errors.phone.message}</p>
                      )}
                    </div>
                    <div>
                      <label className="sw-label">Profile *</label>
                      <select className="sw-input" {...register("audience_type")}>
                        <option value="students">Student</option>
                        <option value="graduates">Graduate</option>
                        <option value="professionals">Working Professional</option>
                      </select>
                    </div>
                    <div>
                      <label className="sw-label">City</label>
                      <input type="text" className="sw-input" {...register("city")} />
                    </div>
                    <div>
                      <label className="sw-label">College / Organization</label>
                      <input
                        type="text"
                        className="sw-input"
                        {...register("organization_or_college")}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="sw-label">Payment Plan</label>
                      <select className="sw-input" {...register("payment_plan")}>
                        <option value="full">Full Payment</option>
                        <option value="installment">Installment Plan</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setEnrolModalOpen(false)}
                      className="sw-btn-outline"
                    >
                      Cancel
                    </button>
                    <button type="submit" disabled={isSubmitting} className="sw-btn-primary">
                      {isSubmitting ? "Confirming Seat..." : "Confirm Registration"}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
