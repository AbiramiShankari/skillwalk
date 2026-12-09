"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarDays,
  GraduationCap,
  IndianRupee,
  PhoneCall,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import type { DashboardOverview } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { formatDate, formatMoney, humanizeEnum } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.getDashboard({
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setData(res.data);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  const maxMonthlyEnrolments = Math.max(
    1,
    ...(data?.admission_stats?.map((s) => s.enrolments) ?? [1]),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Dashboard Overview</h1>
          <p className="text-sm text-brand-muted">
            Real-time snapshot of Skillwalk courses, batches, admissions, and enquiries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="sw-input w-auto py-1.5 text-xs"
            aria-label="Start date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="sw-input w-auto py-1.5 text-xs"
            aria-label="End date"
          />
          <button type="button" onClick={load} className="sw-btn-outline py-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Apply
          </button>
        </div>
      </div>

      {!data && loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white border border-brand-border" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Total / Published Courses"
              value={`${data.published_courses} / ${data.total_courses}`}
              icon={<BookOpen className="h-5 w-5 text-brand-navy" />}
              href="/admin/courses"
            />
            <KpiCard
              label="Active / Upcoming Batches"
              value={`${data.active_batches} / ${data.upcoming_batches}`}
              icon={<CalendarDays className="h-5 w-5 text-brand-navy" />}
              href="/admin/batches"
            />
            <KpiCard
              label="New / Total Enquiries"
              value={`${data.new_enquiries} / ${data.total_enquiries}`}
              icon={<PhoneCall className="h-5 w-5 text-brand-navy" />}
              href="/admin/enquiries"
            />
            <KpiCard
              label="Students / Active Enrolments"
              value={`${data.total_students} / ${data.active_enrolments}`}
              icon={<GraduationCap className="h-5 w-5 text-brand-navy" />}
              href="/admin/students"
            />
            <KpiCard
              label="Collected Revenue"
              value={formatMoney(data.total_revenue)}
              icon={<IndianRupee className="h-5 w-5 text-brand-navy" />}
              href="/admin/reports"
            />
            <KpiCard
              label="Pending Balances"
              value={formatMoney(data.pending_balance)}
              icon={<TrendingUp className="h-5 w-5 text-brand-navy" />}
              href="/admin/reports"
            />
          </div>

          {/* Visualizations */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs lg:col-span-7">
              <h2 className="text-base font-extrabold text-brand-navy">
                Monthly Admission Statistics
              </h2>
              {data.admission_stats.length === 0 ? (
                <p className="mt-6 text-sm text-brand-muted">
                  No enrolment records in the selected date window yet.
                </p>
              ) : (
                <div className="mt-6 space-y-3">
                  {data.admission_stats.map((stat) => {
                    const widthPct = Math.max(
                      8,
                      Math.round((stat.enrolments / maxMonthlyEnrolments) * 100),
                    );
                    return (
                      <div key={stat.month} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span>{stat.month}</span>
                          <span>
                            {stat.enrolments} enrolments · {formatMoney(stat.revenue)}
                          </span>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-brand-light">
                          <div
                            className="h-full rounded-full bg-brand-navy transition-all"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs lg:col-span-5">
              <h2 className="text-base font-extrabold text-brand-navy">
                Enquiry Pipeline Breakdown
              </h2>
              {data.enquiry_funnel.length === 0 ? (
                <p className="mt-6 text-sm text-brand-muted">No enquiries recorded yet.</p>
              ) : (
                <div className="mt-5 space-y-2.5">
                  {data.enquiry_funnel.map((item) => (
                    <div
                      key={item.lead_status}
                      className="flex items-center justify-between rounded-xl bg-brand-light px-4 py-2.5 text-sm"
                    >
                      <StatusBadge status={item.lead_status} />
                      <span className="font-extrabold text-brand-ink">{item.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tables */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-brand-navy">Recent Enquiries</h2>
                <Link href="/admin/enquiries" className="text-xs font-bold text-brand-navy hover:underline">
                  View all →
                </Link>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-brand-border text-brand-muted">
                      <th className="pb-2 font-bold">Lead</th>
                      <th className="pb-2 font-bold">Audience</th>
                      <th className="pb-2 font-bold">Status</th>
                      <th className="pb-2 font-bold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {data.recent_enquiries.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-brand-muted">
                          No enquiries yet.
                        </td>
                      </tr>
                    ) : (
                      data.recent_enquiries.map((e) => (
                        <tr key={e.id}>
                          <td className="py-2.5 font-semibold text-brand-ink">
                            {e.student_name}
                            <div className="text-[11px] font-normal text-brand-muted">
                              {e.course_name || e.email}
                            </div>
                          </td>
                          <td className="py-2.5">{humanizeEnum(e.audience_type)}</td>
                          <td className="py-2.5">
                            <StatusBadge status={e.lead_status} />
                          </td>
                          <td className="py-2.5 text-brand-muted">{formatDate(e.created_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-brand-navy">Upcoming Batch Starts</h2>
                <Link href="/admin/batches" className="text-xs font-bold text-brand-navy hover:underline">
                  View all →
                </Link>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-brand-border text-brand-muted">
                      <th className="pb-2 font-bold">Batch</th>
                      <th className="pb-2 font-bold">Starts</th>
                      <th className="pb-2 font-bold">Seats</th>
                      <th className="pb-2 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {data.upcoming_batch_starts.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-brand-muted">
                          No upcoming batches scheduled.
                        </td>
                      </tr>
                    ) : (
                      data.upcoming_batch_starts.map((b) => (
                        <tr key={b.id}>
                          <td className="py-2.5 font-semibold text-brand-ink">
                            <Link href={`/admin/batches/${b.id}`} className="hover:underline">
                              {b.batch_code} · {b.name}
                            </Link>
                            <div className="text-[11px] font-normal text-brand-muted">
                              {b.course_name}
                            </div>
                          </td>
                          <td className="py-2.5">{formatDate(b.start_date)}</td>
                          <td className="py-2.5 font-semibold">
                            {b.available_seats} / {b.max_capacity}
                          </td>
                          <td className="py-2.5">
                            <StatusBadge status={b.status} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon,
  href,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-brand-navy/30 hover:shadow-card"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-brand-muted">
          {label}
        </span>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-yellow">
          {icon}
        </div>
      </div>
      <p className="mt-3 text-2xl font-extrabold text-brand-ink">{value}</p>
    </Link>
  );
}
