"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MessageSquarePlus, Search, UserCheck } from "lucide-react";
import type { EnquiryDetail } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { formatDate, humanizeEnum } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";

const LEAD_STATUSES = [
  "new",
  "contacted",
  "interested",
  "follow_up",
  "converted",
  "not_interested",
  "closed",
];

export default function AdminEnquiriesPage() {
  const { pushToast } = useToast();
  const [enquiries, setEnquiries] = useState<EnquiryDetail[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listEnquiries({
        search: search || undefined,
        status: statusFilter || undefined,
        per_page: 40,
      });
      setEnquiries(res.data.items);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = async (id: string, lead_status: string) => {
    await adminService.updateEnquiry(id, { lead_status });
    pushToast({ type: "success", title: "Lead status updated" });
    load();
  };

  const handleFollowUp = async (id: string, dateStr: string) => {
    if (!dateStr) return;
    await adminService.updateEnquiry(id, {
      follow_up_date: new Date(dateStr).toISOString(),
    });
    pushToast({ type: "success", title: "Follow-up scheduled" });
    load();
  };

  const handleAddNote = async (id: string) => {
    const text = noteInputs[id]?.trim();
    if (!text) return;
    await adminService.addEnquiryNote(id, text);
    setNoteInputs((prev) => ({ ...prev, [id]: "" }));
    pushToast({ type: "success", title: "Note added" });
    load();
  };

  const handleConvert = async (id: string) => {
    try {
      await adminService.convertEnquiry(id);
      pushToast({ type: "success", title: "Lead converted to student profile" });
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Conversion failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-ink">Enquiry & Lead Pipeline</h1>
        <p className="text-sm text-brand-muted">
          Track website leads, follow-up dates, internal counselor notes, and student conversions.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-brand-border bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-brand-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search enquiries by name, email, or phone..."
            className="sw-input pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sw-input w-48"
        >
          <option value="">All Lead Statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {humanizeEnum(s)}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-brand-border bg-white" />
      ) : enquiries.length === 0 ? (
        <EmptyState
          title="No enquiries match your filters"
          description="Incoming enquiries from public website forms will appear here automatically."
        />
      ) : (
        <div className="space-y-4">
          {enquiries.map((item) => {
            const enq = item.enquiry;
            return (
              <div
                key={enq.id}
                className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-extrabold text-brand-ink">
                        {enq.student_name}
                      </h3>
                      <StatusBadge status={enq.lead_status} />
                      <span className="rounded-md bg-brand-light px-2 py-0.5 text-xs font-bold text-brand-navy">
                        {humanizeEnum(enq.audience_type)}
                      </span>
                      <span className="text-xs text-brand-muted">
                        Source: {enq.source} · {formatDate(enq.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-brand-muted">
                      {enq.email} · {enq.phone}
                      {` · Interested Course: ${item.course_name || "Not specified"}`}
                      {item.batch_name ? ` (${item.batch_name})` : ""}
                    </p>
                    {enq.message && (
                      <p className="mt-2 rounded-xl bg-brand-light/70 px-3.5 py-2 text-xs text-brand-ink">
                        &ldquo;{enq.message}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={enq.lead_status}
                      onChange={(e) => handleStatusChange(enq.id, e.target.value)}
                      className="sw-input w-40 py-1.5 text-xs font-bold"
                    >
                      {LEAD_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {humanizeEnum(s)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={enq.follow_up_date ? enq.follow_up_date.slice(0, 10) : ""}
                      onChange={(e) => handleFollowUp(enq.id, e.target.value)}
                      className="sw-input w-36 py-1.5 text-xs"
                      title="Follow-up date"
                    />
                    {enq.lead_status !== "converted" && (
                      <button
                        type="button"
                        onClick={() => handleConvert(enq.id)}
                        className="sw-btn-navy px-3 py-1.5 text-xs"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Convert to Student
                      </button>
                    )}
                  </div>
                </div>

                {/* Notes */}
                <div className="border-t border-brand-border pt-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={noteInputs[enq.id] || ""}
                      onChange={(e) =>
                        setNoteInputs((prev) => ({ ...prev, [enq.id]: e.target.value }))
                      }
                      placeholder="Add follow-up note..."
                      className="sw-input py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddNote(enq.id)}
                      className="sw-btn-outline shrink-0 py-1.5 text-xs"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      Add Note
                    </button>
                  </div>

                  {item.notes.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {item.notes.map((n) => (
                        <div
                          key={n.id}
                          className="flex items-center justify-between text-xs text-brand-muted"
                        >
                          <span>
                            <strong className="text-brand-ink">
                              {n.admin_name || "Admin"}:
                            </strong>{" "}
                            {n.note}
                          </span>
                          <span>{formatDate(n.created_at)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
