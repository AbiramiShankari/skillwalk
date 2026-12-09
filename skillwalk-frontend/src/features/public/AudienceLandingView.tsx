import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { PublicCourseListItem } from "@/types/api";
import { CourseCard } from "@/components/public/CourseCard";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { EmptyState } from "@/components/ui/EmptyState";

interface AudienceLandingViewProps {
  audience: "students" | "graduates" | "professionals";
  badge: string;
  headline: string;
  description: string;
  heroImage: string;
  pillars: Array<{ title: string; body: string }>;
  courses: PublicCourseListItem[];
}

export function AudienceLandingView({
  audience,
  badge,
  headline,
  description,
  heroImage,
  pillars,
  courses,
}: AudienceLandingViewProps) {
  return (
    <div>
      {/* Editorial Hero */}
      <section className="bg-brand-navy py-16 text-white lg:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <span className="inline-flex rounded-full bg-brand-yellow px-3.5 py-1 text-xs font-extrabold uppercase tracking-widest text-brand-navy">
              {badge}
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl">
              {headline}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/80">
              {description}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#programs" className="sw-btn-primary">
                View Matching Programs
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#advisor"
                className="inline-flex items-center justify-center rounded-xl border border-white/25 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Speak With an Advisor
              </a>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-3xl border-4 border-brand-yellow/80 shadow-editorial">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroImage}
                alt={badge}
                className="h-72 w-full object-cover sm:h-80"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="bg-brand-light py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-3">
            {pillars.map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs"
              >
                <CheckCircle2 className="h-6 w-6 text-brand-navy" />
                <h2 className="mt-3 text-lg font-extrabold text-brand-ink">
                  {pillar.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-brand-muted">
                  {pillar.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live API Courses for Audience */}
      <section id="programs" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-navy">
                Live Cohort Catalog
              </p>
              <h2 className="mt-1 text-3xl font-extrabold text-brand-ink">
                Recommended Programs
              </h2>
            </div>
            <Link
              href={`/courses?audience=${audience}`}
              className="text-sm font-bold text-brand-navy hover:underline"
            >
              View full catalog →
            </Link>
          </div>

          <div className="mt-8">
            {courses.length === 0 ? (
              <EmptyState
                title="Programs for this pathway are updating"
                description="Explore our full course catalog or leave an enquiry below to receive upcoming cohort dates."
                action={
                  <Link href="/courses" className="sw-btn-navy">
                    Browse All Courses
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {courses.map((item) => (
                  <CourseCard key={item.course.id} item={item} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Enquiry Section */}
      <section id="advisor" className="bg-brand-light py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <EnquiryForm
            defaultAudience={audience}
            courses={courses}
            source={`landing:${audience}`}
          />
        </div>
      </section>
    </div>
  );
}
