"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ArrowRight } from "lucide-react";
import { SkillwalkLogo } from "@/components/ui/SkillwalkLogo";

interface PromoBannerProps {
  enabled?: boolean;
  text?: string;
  ctaText?: string;
  ctaHref?: string;
}

const NAV_LINKS = [
  { href: "/for-students", label: "For Students" },
  { href: "/for-graduates", label: "For Graduates" },
  { href: "/for-professionals", label: "For Professionals" },
  { href: "/courses", label: "Courses" },
  { href: "/contact", label: "Contact" },
];

export function PublicNavbar({ promo }: { promo?: PromoBannerProps }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-brand-border bg-white">

      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/skillwalk-header-logo.jpg"
            alt="SkillWalk — Bridging Talent with Opportunity"
            className="h-12 w-auto object-contain mix-blend-multiply sm:h-14"
          />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? "bg-brand-light text-brand-navy"
                    : "text-brand-ink/80 hover:bg-brand-light hover:text-brand-navy"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link href="/admin/login" className="text-xs font-bold uppercase tracking-wider text-brand-muted hover:text-brand-navy">
            Admin Portal
          </Link>
          <Link href="/courses" className="sw-btn-primary">
            Explore Programs
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex items-center justify-center rounded-xl border border-brand-border p-2 text-brand-navy lg:hidden"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-brand-border bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-1.5">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-brand-ink hover:bg-brand-light"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-brand-border pt-3">
              <Link
                href="/courses"
                onClick={() => setMobileOpen(false)}
                className="sw-btn-primary w-full"
              >
                Explore Programs
              </Link>
              <Link
                href="/admin/login"
                onClick={() => setMobileOpen(false)}
                className="sw-btn-outline w-full"
              >
                Admin Portal
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
