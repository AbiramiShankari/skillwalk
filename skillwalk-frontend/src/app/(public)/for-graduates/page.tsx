import type { Metadata } from "next";
import { publicService } from "@/services/public.service";
import { AudienceLandingView } from "@/features/public/AudienceLandingView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "For Graduates",
  description: "Job-ready accelerators, capstone sprints, and interview preparation for graduates.",
};

export default async function ForGraduatesPage() {
  const courses = await publicService.listCourses({ audience: "graduates", per_page: 9 });

  return (
    <AudienceLandingView
      audience="graduates"
      badge="For Fresh & Recent Graduates"
      headline="Bridge the Campus-to-Corporate Gap with Confidence"
      description="Transition from degree theory to day-one workplace readiness through intensive applied cohorts, live mock interviews, and practitioner-reviewed capstone projects."
      heroImage="/images/for-graduates-hero.jpg"
      pillars={[
        {
          title: "Intensive Applied Sprints",
          body: "Work on production-style briefs with code and deliverable reviews from industry mentors.",
        },
        {
          title: "Structured Interview Readiness",
          body: "Dedicated technical drills, STAR storytelling workshops, and resume architecture.",
        },
        {
          title: "Small-Cohort Accountability",
          body: "Capped batch sizes ensure your work is seen, critiqued, and elevated every week.",
        },
      ]}
      courses={courses.items}
    />
  );
}
