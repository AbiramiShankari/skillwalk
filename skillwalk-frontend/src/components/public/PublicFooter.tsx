import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { SkillwalkLogo } from "@/components/ui/SkillwalkLogo";

interface PublicFooterProps {
  aboutText?: string;
  copyright?: string;
  contact?: {
    email?: string;
    phone?: string;
    address?: string;
    office_hours?: string;
  };
  social?: {
    linkedin?: string;
    youtube?: string;
    instagram?: string;
    x?: string;
  };
}

export function PublicFooter({
  aboutText,
  copyright,
  contact,
  social,
}: PublicFooterProps) {
  return (
    <footer className="bg-brand-navy text-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <SkillwalkLogo variant="dark" showTagline />
            <p className="text-sm leading-relaxed text-white/75">
              {aboutText ||
                "A modern learning, professional development and career growth platform serving students, graduates and working professionals."}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-yellow">
              Learning Pathways
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li>
                <Link href="/for-students" className="hover:text-brand-yellow">
                  For Students
                </Link>
              </li>
              <li>
                <Link href="/for-graduates" className="hover:text-brand-yellow">
                  For Graduates
                </Link>
              </li>
              <li>
                <Link href="/for-professionals" className="hover:text-brand-yellow">
                  For Professionals
                </Link>
              </li>
              <li>
                <Link href="/courses" className="hover:text-brand-yellow">
                  All Courses & Batches
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-yellow">
              Platform & Support
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li>
                <Link href="/contact" className="hover:text-brand-yellow">
                  Contact Admissions
                </Link>
              </li>
              <li>
                <Link href="/admin/login" className="hover:text-brand-yellow">
                  Administrator Login
                </Link>
              </li>
              {social?.linkedin && (
                <li>
                  <a href={social.linkedin} target="_blank" rel="noreferrer" className="hover:text-brand-yellow">
                    LinkedIn
                  </a>
                </li>
              )}
              {social?.youtube && (
                <li>
                  <a href={social.youtube} target="_blank" rel="noreferrer" className="hover:text-brand-yellow">
                    YouTube
                  </a>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-yellow">
              Admissions Desk
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-white/80">
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-yellow" />
                <span>{contact?.email || "contact@skillwalk.in"}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand-yellow" />
                <span>{contact?.phone || "7306313331"}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-yellow" />
                <span>{contact?.address || "Skillwalk Training and Staffing Solutions, Jayanagar, Vadavalli, Coimbatore, Tamil Nadu 641041"}</span>
              </li>
              {contact?.office_hours && (
                <li className="text-xs text-white/60">{contact.office_hours}</li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/15 pt-6 text-xs text-white/60 sm:flex-row sm:items-center">
          <p>{copyright || `© ${new Date().getFullYear()} Skillwalk. All rights reserved.`}</p>
          <p className="font-semibold text-brand-yellow/90">Learn. Grow. Move Forward.</p>
        </div>
      </div>
    </footer>
  );
}
