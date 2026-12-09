import Link from "next/link";
import { ArrowRight, Calendar, Clock, Monitor, Users } from "lucide-react";
import type { PublicCourseListItem } from "@/types/api";
import { formatDate, formatMoney, humanizeEnum } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function CourseCard({ item }: { item: PublicCourseListItem }) {
  const { course, category, pricing, upcoming_batches, total_available_seats } = item;
  const nextBatch = upcoming_batches[0];
  const hasDiscount =
    Number.parseFloat(pricing.course_or_batch_discount) > 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-brand-border bg-white shadow-card transition hover:-translate-y-0.5 hover:border-brand-navy/30 hover:shadow-card-hover">
      <div className="relative aspect-video w-full overflow-hidden bg-slate-50">
        {course.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={course.thumbnail_url}
            alt={course.name}
            className="h-full w-full object-contain transition duration-500 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between bg-brand-navy p-5 text-white">
            <span className="inline-flex w-fit rounded-full bg-brand-yellow px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-brand-navy">
              {category?.name || humanizeEnum(course.target_audience)}
            </span>
            <p className="text-lg font-extrabold leading-snug text-white/95 line-clamp-2">
              {course.name}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-brand-muted">
          <span>{category?.name || "Career Program"}</span>
          <span>{humanizeEnum(course.level)}</span>
        </div>

        <h3 className="mt-2 text-lg font-extrabold leading-snug text-brand-ink group-hover:text-brand-navy">
          <Link href={`/courses/${course.slug}`}>{course.name}</Link>
        </h3>

        <p className="mt-2 line-clamp-2 text-sm text-brand-muted">
          {course.short_description}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-brand-light p-3 text-xs font-semibold text-brand-ink">
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-brand-navy" />
            <span>{course.duration_label}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Monitor className="h-3.5 w-3.5 text-brand-navy" />
            <span>{humanizeEnum(course.learning_mode)}</span>
          </div>
          {nextBatch ? (
            <>
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-brand-navy" />
                <span>Starts {formatDate(nextBatch.batch.start_date)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-brand-navy" />
                <span>{total_available_seats} seats left</span>
              </div>
            </>
          ) : (
            <div className="col-span-2 text-brand-muted">
              Upcoming batch schedule announced soon
            </div>
          )}
        </div>

        {nextBatch && (
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-brand-muted">
              Batch: {nextBatch.batch.batch_code}
            </span>
            <StatusBadge status={nextBatch.batch.status} />
          </div>
        )}

        <div className="mt-auto flex items-end justify-between border-t border-brand-border pt-4 mt-5">
          <div>
            {hasDiscount && (
              <p className="text-xs font-semibold text-brand-muted line-through">
                {formatMoney(pricing.original_price, pricing.currency)}
              </p>
            )}
            <p className="text-xl font-extrabold text-brand-navy">
              {formatMoney(pricing.final_payable, pricing.currency)}
            </p>
            <p className="text-[11px] font-medium text-brand-muted">
              Incl. taxes & registration
            </p>
          </div>
          <Link href={`/courses/${course.slug}`} className="sw-btn-navy px-4 py-2 text-xs">
            View Details
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
