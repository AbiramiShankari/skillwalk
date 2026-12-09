import Link from "next/link";
import { ArrowRight, Calendar, Star, Users } from "lucide-react";
import { publicService } from "@/services/public.service";
import { HomeInteractiveClient } from "@/features/public/HomeInteractiveClient";
import { FaqAccordion, type FaqItem } from "@/components/public/FaqAccordion";
import { EnquiryForm } from "@/components/public/EnquiryForm";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [homeCms, coursesData, categories, testimonials, trainers] = await Promise.all([
    publicService.getCmsPage("home"),
    publicService.listCourses({ per_page: 20 }),
    publicService.listCategories(),
    publicService.listTestimonials(),
    publicService.listTrainers(),
  ]);

  const sections = homeCms?.sections ?? [];
  const faqSec = sections.find((s) => s.section_key === "faqs");
  const allCourses = coursesData.items ?? [];

  const upcomingBatches = allCourses
    .flatMap((item) =>
      (item.upcoming_batches ?? []).map((b) => ({
        ...b,
        courseName: item.course.name,
        courseSlug: item.course.slug,
      }))
    )
    .sort((a, b) => {
      const aDate = new Date((a.batch ?? a).start_date).getTime();
      const bDate = new Date((b.batch ?? b).start_date).getTime();
      return aDate - bDate;
    })
    .slice(0, 6);

  const faqs: FaqItem[] =
    (faqSec?.content?.items as FaqItem[] | undefined)?.length
      ? (faqSec!.content.items as FaqItem[])
      : [
          {
            question: "Are SkillWalk programmes suitable for beginners?",
            answer:
              "Yes. Selected programmes are designed for beginners, while others may require basic technical knowledge. Check the eligibility and prerequisites of each programme.",
          },
          {
            question: "Which learning modes are available?",
            answer:
              "SkillWalk supports Online, Offline, and Hybrid learning modes depending on the specific programme and batch schedule.",
          },
          {
            question: "Do I need prior programming experience?",
            answer:
              "Not necessarily. Requirements vary by programme. Beginners can explore programmes that start with foundational concepts.",
          },
          {
            question: "Are the programmes practical or theory-based?",
            answer:
              "Programmes combine core concepts with hands-on exercises, guided tasks, and a practical capstone project where supported.",
          },
          {
            question: "Will I receive a certificate?",
            answer:
              "Certificate availability depends on the selected programme. Please check the individual programme details page for certificate information.",
          },
          {
            question: "Can college students join?",
            answer:
              "Yes, college students can join programmes whose eligibility and prerequisites match their current background.",
          },
          {
            question: "Can working professionals join?",
            answer:
              "Yes. Working professionals can explore programmes designed for upskilling and choose weekday or weekend batches where available.",
          },
          {
            question: "How do I enrol in a programme?",
            answer:
              "You can browse a programme, select an open batch, and complete the registration form or submit an enquiry for advisor assistance.",
          },
          {
            question: "How long does a programme take?",
            answer:
              "Duration varies by programme (typically between 8 weeks and 9 months). Check each programme's detail page for exact hours and duration.",
          },
          {
            question: "How can I speak with an advisor?",
            answer:
              "Use the Talk to an Advisor button or submit the enquiry form below, and our admissions team will reach out to help you.",
          },
        ];

  return (
    <div className="bg-white">
      <HomeInteractiveClient courses={allCourses} categories={categories} />

      {/* Upcoming Batches */}
      <section className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <span className="inline-flex rounded-full bg-brand-yellow px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-brand-navy">
              Upcoming Batches
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">
              Don&apos;t Wait for the Perfect Time. Start Building Your Future.
            </h2>
            <p className="mt-2 text-base text-brand-muted">
              Your next career milestone starts here. Choose your preferred batch and take the first step towards building industry-ready skills.
            </p>
          </div>
          <Link href="/courses" className="sw-btn-secondary">
            Browse Catalogue
          </Link>
        </div>

        {upcomingBatches.length > 0 ? (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {upcomingBatches.slice(0, 4).map((b, idx) => {
              const batch = ((b as unknown as { batch?: typeof b }).batch ?? b) as unknown as {
                id: string;
                name: string;
                status: string;
                days_of_week?: string[];
                start_date: string;
                learning_mode: string;
                available_seats: number;
              };
              const isFirst = idx === 0;
              const statusLabel =
                batch.status === "registration_open"
                  ? "Registrations Open"
                  : batch.status === "filling_fast"
                    ? "Limited Seats Remaining"
                    : batch.status === "full"
                      ? "Closed"
                      : "Coming Soon";
              const isWeekend = (batch.days_of_week || []).some((d) =>
                ["Sat", "Sun"].includes(d)
              );
              return (
                <div
                  key={batch.id}
                  className={`sw-card flex flex-col justify-between p-6 transition-all hover:-translate-y-0.5 hover:shadow-md ${
                    isFirst ? "border-2 border-brand-navy bg-[#F5F6FC]" : "bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                          batch.status === "registration_open"
                            ? "bg-emerald-100 text-emerald-800"
                            : batch.status === "filling_fast"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-brand-navy"
                        }`}
                      >
                        {statusLabel}
                      </span>
                      <span className="text-[11px] font-bold uppercase text-brand-muted">
                        {isWeekend ? "Weekend" : "Weekday"}
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-extrabold text-brand-navy">
                      {batch.name}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-brand-muted">
                      {b.courseName}
                    </p>
                    <div className="mt-4 space-y-1.5 text-xs text-brand-muted">
                      <p>
                        <Calendar className="mr-1.5 inline h-3.5 w-3.5 text-brand-navy" />
                        Starts {String(batch.start_date).slice(0, 10)}
                      </p>
                      <p>
                        Mode: <span className="font-semibold capitalize text-brand-navy">{batch.learning_mode}</span> ·{" "}
                        <span className="font-semibold text-brand-navy">{batch.available_seats} seats</span>
                      </p>
                    </div>
                  </div>
                  <Link
                    href="#enquiry-section"
                    className={`mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                      isFirst
                        ? "bg-brand-navy text-white hover:bg-brand-navy/90"
                        : "bg-brand-yellow text-brand-navy hover:bg-brand-yellow/90"
                    }`}
                  >
                    Enquire Now <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-brand-border bg-brand-light p-6">
            <p className="text-sm font-semibold text-brand-navy">
              New cohort dates are opening soon. Submit an enquiry below to reserve your preferred batch.
            </p>
          </div>
        )}
      </section>

      {/* Trainers & Mentors */}
      {trainers.length > 0 && (
        <section className="border-t border-brand-border bg-brand-light py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-extrabold text-brand-navy sm:text-3xl">
              Trainers &amp; Mentors
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {trainers.slice(0, 6).map((t) => (
                <div key={t.id} className="sw-card bg-white p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-navy text-sm font-bold text-brand-yellow">
                      <Users className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-brand-navy">{t.full_name}</h3>
                      <p className="text-xs text-brand-muted">{t.headline}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-brand-muted line-clamp-3">{t.bio}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Testimonials */}
      {testimonials.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-extrabold text-brand-navy sm:text-3xl">
            Learner Stories
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {testimonials.slice(0, 3).map((t) => (
              <div key={t.id} className="sw-card p-6">
                <div className="flex gap-1 text-brand-yellow">
                  {Array.from({ length: t.rating || 5 }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-brand-ink">&ldquo;{t.quote}&rdquo;</p>
                <p className="mt-4 text-xs font-bold text-brand-navy">
                  {t.author_name} · {t.author_role}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FAQs & Enquiry Form */}
      <section id="enquiry-section" className="border-t border-brand-border bg-brand-light py-14">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <h2 className="text-2xl font-extrabold text-brand-navy sm:text-3xl">
                Got Questions? We&apos;ve Got Answers.
              </h2>
              <p className="mt-2 text-sm text-brand-muted">
                Everything you need to know before starting your SkillWalk learning journey.
              </p>
            </div>
            <FaqAccordion items={faqs} />
          </div>
          <div className="lg:col-span-6">
            <EnquiryForm source="homepage" courses={allCourses} />
          </div>
        </div>
      </section>
    </div>
  );
}
