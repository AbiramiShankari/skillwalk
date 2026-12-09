"use client";

import React, { useEffect, useState } from "react";
import { Search, SlidersHorizontal, Loader2 } from "lucide-react";
import { publicService } from "@/services/public.service";
import type { CourseCategory, PaginatedData, PublicCourseListItem } from "@/types/api";
import { CourseCard } from "@/components/public/CourseCard";
import { EmptyState } from "@/components/ui/EmptyState";

interface CourseCatalogClientProps {
  initialCourses: PaginatedData<PublicCourseListItem>;
  categories: CourseCategory[];
  initialAudience?: string;
}

export function CourseCatalogClient({
  initialCourses,
  categories,
  initialAudience = "",
}: CourseCatalogClientProps) {
  const [data, setData] = useState<PaginatedData<PublicCourseListItem>>(initialCourses);
  const [search, setSearch] = useState("");
  const [audience, setAudience] = useState(initialAudience);
  const [offeringType, setOfferingType] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [learningMode, setLearningMode] = useState("");
  const [sort, setSort] = useState("featured");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    if (!hasInteracted) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await publicService.listCourses({
          search: search || undefined,
          audience: audience || undefined,
          offering_type: offeringType || undefined,
          category_id: categoryId || undefined,
          learning_mode: learningMode || undefined,
          sort,
          page,
          per_page: 12,
        });
        if (active) setData(res);
      } finally {
        if (active) setLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, audience, offeringType, categoryId, learningMode, sort, page, hasInteracted]);

  const updateFilter = (fn: () => void) => {
    setHasInteracted(true);
    setPage(1);
    fn();
  };

  return (
    <div className="space-y-8">
      {/* Filter Bar */}
      <div className="rounded-xl border border-brand-border bg-white p-3 sm:p-4 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-nowrap lg:items-center">
          <div className="relative w-full lg:w-[40%] lg:shrink-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => updateFilter(() => setSearch(e.target.value))}
              placeholder="Search programs by skill, title, or topic"
              className="sw-input h-10 !pl-10"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-1 lg:items-center lg:gap-3">
            <select
              value={offeringType}
              onChange={(e) => updateFilter(() => setOfferingType(e.target.value))}
              className="sw-input h-10 w-full lg:flex-1"
              aria-label="Filter by offering type"
            >
              <option value="">All Types</option>
              <option value="workshop">Workshops</option>
              <option value="course">Courses</option>
              <option value="cohort">Cohorts</option>
              <option value="webinar">Webinars</option>
            </select>

            <select
              value={audience}
              onChange={(e) => updateFilter(() => setAudience(e.target.value))}
              className="sw-input h-10 w-full lg:flex-1"
              aria-label="Filter by audience"
            >
              <option value="">All Audiences</option>
              <option value="students">For Students</option>
              <option value="graduates">For Graduates</option>
              <option value="professionals">For Professionals</option>
            </select>

            <select
              value={categoryId}
              onChange={(e) => updateFilter(() => setCategoryId(e.target.value))}
              className="sw-input h-10 w-full lg:flex-1"
              aria-label="Filter by category"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={learningMode}
              onChange={(e) => updateFilter(() => setLearningMode(e.target.value))}
              className="sw-input h-10 w-full lg:flex-1"
              aria-label="Filter by learning mode"
            >
              <option value="">Any Mode</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-brand-border/80 pt-3 text-xs text-brand-muted">
          <div className="flex items-center gap-2 font-semibold">
            <SlidersHorizontal className="h-3.5 w-3.5 text-brand-navy" />
            <span>
              Showing {data.items.length} of {data.pagination.total} published programs
            </span>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-navy" />}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold">Sort by:</span>
            <select
              value={sort}
              onChange={(e) => updateFilter(() => setSort(e.target.value))}
              className="rounded-lg border border-brand-border bg-white px-2.5 py-1 text-xs font-semibold text-brand-ink"
            >
              <option value="featured">Featured First</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Fee: Low to High</option>
              <option value="price_desc">Fee: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results */}
      {data.items.length === 0 ? (
        <EmptyState
          title="No matching published courses yet"
          description="Try clearing a filter or check back shortly as Skillwalk administrators publish new cohorts."
          action={
            hasInteracted ? (
              <button
                type="button"
                onClick={() => {
                  setHasInteracted(true);
                  setSearch("");
                  setAudience("");
                  setOfferingType("");
                  setCategoryId("");
                  setLearningMode("");
                  setPage(1);
                }}
                className="sw-btn-navy"
              >
                Reset All Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {data.items.map((item) => (
            <CourseCard key={item.course.id} item={item} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {data.pagination.total_pages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setHasInteracted(true);
              setPage((p) => Math.max(1, p - 1));
            }}
            className="sw-btn-outline"
          >
            Previous
          </button>
          <span className="px-3 text-sm font-semibold text-brand-ink">
            Page {data.pagination.page} of {data.pagination.total_pages}
          </span>
          <button
            type="button"
            disabled={page >= data.pagination.total_pages}
            onClick={() => {
              setHasInteracted(true);
              setPage((p) => p + 1);
            }}
            className="sw-btn-outline"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
