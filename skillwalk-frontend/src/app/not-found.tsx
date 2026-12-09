import Link from "next/link";
import { SkillwalkLogo } from "@/components/ui/SkillwalkLogo";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-brand-light px-4 text-center">
      <SkillwalkLogo variant="light" showTagline />
      <p className="mt-8 text-xs font-extrabold uppercase tracking-[0.2em] text-brand-navy">
        404 · Page Not Found
      </p>
      <h1 className="mt-2 text-3xl font-extrabold text-brand-ink sm:text-4xl">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2 max-w-md text-sm text-brand-muted">
        The course, batch, or page you requested may have moved or is not currently published.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/" className="sw-btn-navy">
          Go Home
        </Link>
        <Link href="/courses" className="sw-btn-primary">
          Browse Courses
        </Link>
      </div>
    </div>
  );
}
