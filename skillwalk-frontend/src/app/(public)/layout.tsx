import React from "react";
import { publicService } from "@/services/public.service";
import { PublicNavbar } from "@/components/public/PublicNavbar";
import { PublicFooter } from "@/components/public/PublicFooter";

export const dynamic = "force-dynamic";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const globalCms = await publicService.getCmsPage("global");
  const sections = globalCms?.sections ?? [];
  const getSection = (key: string) => sections.find((s) => s.section_key === key);

  const promo = getSection("promo_banner");
  const contact = getSection("contact_details");
  const social = getSection("social_links");
  const footer = getSection("footer");

  return (
    <div className="flex min-h-screen flex-col bg-white text-brand-ink">
      <PublicNavbar />
      <main className="flex-1">{children}</main>
      <PublicFooter
        aboutText={footer?.content?.about_text as string | undefined}
        copyright={footer?.content?.copyright as string | undefined}
        contact={{
          email: contact?.content?.email as string | undefined,
          phone: contact?.content?.phone as string | undefined,
          address: contact?.content?.address as string | undefined,
          office_hours: contact?.content?.office_hours as string | undefined,
        }}
        social={{
          linkedin: social?.content?.linkedin as string | undefined,
          youtube: social?.content?.youtube as string | undefined,
          instagram: social?.content?.instagram as string | undefined,
          x: social?.content?.x as string | undefined,
        }}
      />
    </div>
  );
}
