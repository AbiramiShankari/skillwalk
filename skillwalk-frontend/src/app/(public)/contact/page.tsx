import type { Metadata } from "next";
import { Mail, MapPin, Phone, Clock } from "lucide-react";
import { publicService } from "@/services/public.service";
import { EnquiryForm } from "@/components/public/EnquiryForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact Skillwalk",
  description: "Reach out to Skillwalk admissions advisors for course guidance and batch information.",
};

export default async function ContactPage() {
  const [globalCms, courses] = await Promise.all([
    publicService.getCmsPage("global"),
    publicService.listCourses({ per_page: 25 }),
  ]);

  const contact = globalCms?.sections.find((s) => s.section_key === "contact_details");
  const email = (contact?.content?.email as string) || "contact@skillwalk.in";
  const phone = (contact?.content?.phone as string) || "7306313331";
  const address =
    (contact?.content?.address as string) ||
    "Skillwalk Training and Staffing Solutions, Jayanagar, Vadavalli, Coimbatore, Tamil Nadu 641041";
  const officeHours =
    (contact?.content?.office_hours as string) || "Mon - Sat, 9:30 AM - 6:30 PM IST";

  return (
    <div className="bg-brand-light">
      <section className="bg-brand-navy py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex rounded-full bg-brand-yellow px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-brand-navy">
            Admissions & Advisory
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
            {contact?.title || "Talk to the Skillwalk Team"}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-white/80">
            {contact?.subtitle ||
              "Connect with our learning advisors for syllabus walkthroughs, upcoming batch dates, and corporate cohort enquiries."}
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-card">
            <h2 className="text-xl font-extrabold text-brand-navy">Contact Details</h2>
            <ul className="mt-5 space-y-4 text-sm text-brand-ink">
              <li className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-brand-navy" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-muted">Email</p>
                  <p className="font-semibold">{email}</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-brand-navy" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-muted">Phone</p>
                  <p className="font-semibold">{phone}</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand-navy" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-muted">Campus</p>
                  <p className="font-semibold">{address}</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-navy" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-muted">Office Hours</p>
                  <p className="font-semibold">{officeHours}</p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="lg:col-span-7">
          <EnquiryForm
            courses={courses.items}
            source="contact_page"
            title="Send Us a Message"
            subtitle="Have a question about eligibility, fees, or batch schedules? Our team replies within one business day."
          />
        </div>
      </section>
    </div>
  );
}
