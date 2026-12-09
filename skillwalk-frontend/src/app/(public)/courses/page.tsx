import type { Metadata } from "next";
import { publicService } from "@/services/public.service";
import { CourseCatalogClient } from "@/features/public/CourseCatalogClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Courses & Upcoming Batches",
  description: "Browse published Skillwalk courses, upcoming batch schedules, fees, and available seats.",
};

export default async function CoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ audience?: string; category?: string }>;
}) {
  const sp = await searchParams;
  const [initialCourses, categories] = await Promise.all([
    publicService.listCourses({
      audience: sp.audience,
      category_slug: sp.category,
      per_page: 12,
    }),
    publicService.listCategories(),
  ]);

  return (
    <div className="min-h-screen bg-slate-50/50">
      <section className="border-b border-brand-navy/10 bg-brand-navy py-8 text-white sm:py-10">
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
            Explore Our Programmes
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-white/80 sm:text-base">
            Discover industry-relevant learning programmes and build skills for your future.
          </p>
        </div>
      </section>

      <section className="w-full px-4 py-8 sm:px-6 lg:px-10 xl:px-12">
        <CourseCatalogClient
          initialCourses={initialCourses}
          categories={categories}
          initialAudience={sp.audience || ""}
        />
      </section>
    </div>
  );
}
