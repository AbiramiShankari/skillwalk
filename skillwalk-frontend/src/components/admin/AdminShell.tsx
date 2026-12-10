"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  MessageSquareQuote,
  PhoneCall,
  Settings,
  Shield,
  Users,
  X,
} from "lucide-react";
import type { AuthUser } from "@/types/api";
import { authService } from "@/services/admin.service";
import { SkillwalkLogo } from "@/components/ui/SkillwalkLogo";
import { useToast } from "@/components/ui/ToastProvider";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin/dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" />, permission: "dashboard.view" },
  { href: "/admin/courses", label: "Courses", icon: <BookOpen className="h-4 w-4" />, permission: "courses.view" },
  { href: "/admin/batches", label: "Batches", icon: <CalendarDays className="h-4 w-4" />, permission: "batches.view" },
  { href: "/admin/curriculum", label: "Curriculum", icon: <Layers className="h-4 w-4" />, permission: "curriculum.view" },
  { href: "/admin/trainers", label: "Trainers", icon: <Users className="h-4 w-4" />, permission: "trainers.view" },
  { href: "/admin/students", label: "Students", icon: <GraduationCap className="h-4 w-4" />, permission: "students.view" },
  { href: "/admin/enquiries", label: "Enquiries", icon: <PhoneCall className="h-4 w-4" />, permission: "enquiries.view" },
  { href: "/admin/website", label: "Website CMS", icon: <Globe className="h-4 w-4" />, permission: "cms.view" },
  { href: "/admin/testimonials", label: "Testimonials", icon: <MessageSquareQuote className="h-4 w-4" />, permission: "cms.view" },
  { href: "/admin/reports", label: "Reports", icon: <BarChart3 className="h-4 w-4" />, permission: "reports.view" },
  { href: "/admin/settings", label: "Settings & Pricing", icon: <Settings className="h-4 w-4" />, permission: "settings.manage" },
  { href: "/admin/users", label: "Users & RBAC", icon: <Shield className="h-4 w-4" />, permission: "users.manage" },
];

export function AdminShell({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { pushToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const canAccess = (perm?: string) =>
    !perm ||
    user?.role_code === "super_admin" ||
    (Array.isArray(user?.permissions) && user.permissions.includes(perm));

  const visibleNav = NAV_ITEMS.filter((i) => canAccess(i.permission));

  const handleLogout = async () => {
    try {
      await authService.logout();
      pushToast({ type: "info", title: "Signed out" });
      router.replace("/admin/login");
      router.refresh();
    } catch {
      router.replace("/admin/login");
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-brand-navy text-white">
      <div className="border-b border-white/10 px-5 py-4">
        <SkillwalkLogo variant="dark" showTagline href="/admin/dashboard" />
      </div>

      <nav className="sw-sidebar-scroll flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Admin Sidebar">
        {[
          { title: "Overview", hrefs: ["/admin/dashboard"] },
          { title: "Academic Management", hrefs: ["/admin/courses", "/admin/batches", "/admin/curriculum", "/admin/trainers"] },
          { title: "Student Management", hrefs: ["/admin/students", "/admin/enquiries"] },
          { title: "Website Management", hrefs: ["/admin/website", "/admin/testimonials"] },
          { title: "Analytics", hrefs: ["/admin/reports"] },
          { title: "Administration", hrefs: ["/admin/users", "/admin/settings"] },
        ].map((group) => {
          const groupItems = visibleNav.filter((i) => group.hrefs.includes(i.href));
          if (groupItems.length === 0) return null;
          return (
            <div key={group.title} className="space-y-1">
              <p className="px-3.5 text-[10px] font-extrabold uppercase tracking-wider text-white/50">
                {group.title}
              </p>
              {groupItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/admin/dashboard" && pathname?.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      active
                        ? "bg-brand-yellow text-brand-navy font-bold shadow-xs"
                        : "text-white/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl bg-white/10 p-3 text-xs">
          <p className="font-bold text-white truncate">{user.full_name}</p>
          <p className="text-brand-yellow font-semibold">{user.role_name}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-brand-light text-brand-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{sidebarContent}</div>
          <div
            className="flex-1 bg-brand-ink/50"
            onClick={() => setSidebarOpen(false)}
          />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="absolute right-4 top-4 rounded-xl bg-white p-2 text-brand-navy shadow"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-brand-border bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-brand-border p-2 text-brand-navy lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-muted">
              Skillwalk Admin Operations
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              target="_blank"
              className="hidden items-center gap-1.5 rounded-xl border border-brand-border px-3 py-1.5 text-xs font-bold text-brand-navy hover:bg-brand-light sm:inline-flex"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Public Site
            </Link>
            <Link
              href="/api/v1/docs"
              target="_blank"
              className="hidden items-center gap-1.5 rounded-xl border border-brand-border px-3 py-1.5 text-xs font-bold text-brand-ink hover:bg-brand-light md:inline-flex"
            >
              <FileText className="h-3.5 w-3.5" />
              API Docs
            </Link>
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold text-brand-ink">{user.full_name}</p>
              <p className="text-[11px] text-brand-muted">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-border px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
