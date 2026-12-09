"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import type { ReportPayload } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { EmptyState } from "@/components/ui/EmptyState";

const REPORT_TYPES = [
  { key: "course-performance", label: "Course Performance" },
  { key: "batch-admissions", label: "Batch-wise Admissions" },
  { key: "student-registrations", label: "Student Registrations" },
  { key: "enquiry-conversion", label: "Enquiry Conversion" },
  { key: "revenue", label: "Revenue" },
  { key: "pending-payments", label: "Pending Payments" },
  { key: "upcoming-batches", label: "Upcoming Batches" },
  { key: "trainer-assignments", label: "Trainer Assignments" },
];

export default function AdminReportsPage() {
  const [selected, setSelected] = useState("course-performance");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.getReport(selected, {
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setReport(res.data);
    } finally {
      setLoading(false);
    }
  }, [selected, startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  const xlsxUrl = adminService.getReportExportUrl(selected, "xlsx", {
    start_date: startDate || undefined,
    end_date: endDate || undefined,
  });
  const pdfUrl = adminService.getReportExportUrl(selected, "pdf", {
    start_date: startDate || undefined,
    end_date: endDate || undefined,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Reports & Analytics</h1>
          <p className="text-sm text-brand-muted">
            Generate filtered operational reports and export directly to Excel (.xlsx) or PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="sw-input w-auto py-1.5 text-xs"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="sw-input w-auto py-1.5 text-xs"
          />
          <a href={xlsxUrl} className="sw-btn-navy py-2 text-xs">
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel
          </a>
          <a href={pdfUrl} className="sw-btn-primary py-2 text-xs">
            <FileText className="h-4 w-4" />
            Export PDF
          </a>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.key}
            type="button"
            onClick={() => setSelected(rt.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              selected === rt.key
                ? "bg-brand-navy text-white"
                : "border border-brand-border bg-white text-brand-ink hover:bg-brand-light"
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      {/* Table */}
      {loading ? (
        <div className="h-56 animate-pulse rounded-2xl border border-brand-border bg-white" />
      ) : !report || report.rows.length === 0 ? (
        <EmptyState
          title="No data for this report yet"
          description="Adjust the date filter or wait for records to accumulate."
          action={
            <a href={xlsxUrl} className="sw-btn-outline">
              <Download className="h-4 w-4" />
              Download Empty Template (.xlsx)
            </a>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-brand-border bg-white shadow-xs">
          <div className="border-b border-brand-border px-5 py-3.5 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-brand-navy">{report.title}</h2>
            <span className="text-xs font-semibold text-brand-muted">
              {report.rows.length} rows
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-light text-xs font-extrabold uppercase tracking-wider text-brand-muted">
                <tr>
                  {report.columns.map((col) => (
                    <th key={col} className="px-4 py-3">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {report.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-brand-light/40">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-2.5 text-xs font-medium text-brand-ink">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
