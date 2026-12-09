import type { Metadata } from "next";
import { publicService } from "@/services/public.service";
import { AudienceLandingView } from "@/features/public/AudienceLandingView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "For Professionals",
  description: "Flexible evening and weekend cohorts built for working professionals.",
};

export default async function ForProfessionalsPage() {
  const courses = await publicService.listCourses({ audience: "professionals", per_page: 9 });

  return (
    <AudienceLandingView
      audience="professionals"
      badge="For Working Professionals"
      headline="Accelerate Into Senior & Leadership Roles Without Pausing Work"
      description="High-leverage evening and hybrid cohorts designed around full-time careers—focused on architectural depth, modern tooling, and measurable workplace impact."
      heroImage="/images/for-professionals-hero.jpg"
      pillars={[
        {
          title: "Weekend & Evening Cohorts",
          body: "Predictable session timings built specifically for working schedules across time zones.",
        },
        {
          title: "Peer Network of Practitioners",
          body: "Collaborate alongside experienced engineers, analysts, and leads solving real domain challenges.",
        },
        {
          title: "Executive Mentorship",
          body: "Deep-dive architecture critiques, leadership workshops, and strategic career transitions.",
        },
      ]}
      courses={courses.items}
    />
  );
}
