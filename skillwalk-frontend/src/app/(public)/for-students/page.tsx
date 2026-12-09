import type { Metadata } from "next";
import { publicService } from "@/services/public.service";
import { AudienceLandingView } from "@/features/public/AudienceLandingView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "For Students",
  description: "Practical, mentor-led programs designed for college and university students.",
};

export default async function ForStudentsPage() {
  const courses = await publicService.listCourses({ audience: "students", per_page: 9 });

  return (
    <AudienceLandingView
      audience="students"
      badge="For College & University Students"
      headline="Build Industry-Ready Skills Before You Graduate"
      description="Complement your academic degree with hands-on labs, guided real-world projects, and structured cohort mentorship that prepares you for internships and top graduate roles."
      heroImage="/images/for-students-hero.jpg"
      pillars={[
        {
          title: "Semester-Friendly Schedules",
          body: "Evening and weekend cohorts designed around university timetables and exam calendars.",
        },
        {
          title: "Portfolio-First Learning",
          body: "Graduate with verifiable projects, clean code/case studies, and structured mentor feedback.",
        },
        {
          title: "Early Career Confidence",
          body: "Master technical fundamentals, teamwork habits, and interview articulation early.",
        },
      ]}
      courses={courses.items}
    />
  );
}
