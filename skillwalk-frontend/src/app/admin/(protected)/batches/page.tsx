"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Edit3, Plus, Search, Trash2 } from "lucide-react";
import type { BatchDetail } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminBatchesPage() {
  const { pushToast } = useToast();
  const [batches, setBatches] = useState<BatchDetail[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<BatchDetail | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listBatches({
        search: search || undefined,
        status: statusFilter || undefined,
        per_page: 30,
      });
      setBatches(res.data.items);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminService.deleteBatch(deleteTarget.batch.id);
      pushToast({ type: "success", title: "Batch deleted" });
      setDeleteTarget(null);
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Cannot delete batch",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Batch Management</h1>
          <p className="text-sm text-brand-muted">
            Manage cohort schedules, seat capacity, pricing overrides, and trainer assignments.
          </p>
        </div>
        <Link href="/admin/batches/new" className="sw-btn-primary">
          <Plus className="h-4 w-4" />
          New Batch
        </Link>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-brand-border bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-brand-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by batch code, name, or course..."
            className="sw-input pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sw-input w-48"
        >
          <option value="">All Batch Statuses</option>
          <option value="draft">Draft</option>
          <option value="upcoming">Upcoming</option>
          <option value="registration_open">Registration Open</option>
          <option value="filling_fast">Filling Fast</option>
          <option value="full">Full</option>
          <option value="ongoing">Ongoing</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-brand-border bg-white" />
      ) : batches.length === 0 ? (
        <EmptyState
          title="No batches configured yet"
          description="Create a batch under any course to publish dates, timings, capacity, and registration options."
          action={
            <Link href="/admin/batches/new" className="sw-btn-primary">
              <Plus className="h-4 w-4" />
              Create Batch
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-brand-border bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-light text-xs font-extrabold uppercase tracking-wider text-brand-muted">
                <tr>
                  <th className="px-4 py-3">Batch & Course</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Seats</th>
                  <th className="px-4 py-3">Payable Fee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {batches.map((item) => (
                  <tr key={item.batch.id} className="hover:bg-brand-light/40">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/batches/${item.batch.id}`}
                        className="font-bold text-brand-ink hover:text-brand-navy hover:underline"
                      >
                        {item.batch.batch_code} · {item.batch.name}
                      </Link>
                      <p className="text-xs text-brand-muted">{item.course_name}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold">
                        {formatDate(item.batch.start_date)} – {formatDate(item.batch.end_date)}
                      </p>
                      <p className="text-brand-muted">
                        {formatTime(item.batch.class_start_time)} – {formatTime(item.batch.class_end_time)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold">
                      {item.batch.available_seats} avail / {item.batch.max_capacity} cap
                      <p className="font-normal text-brand-muted">
                        {item.confirmed_enrolments} confirmed
                      </p>
                    </td>
                    <td className="px-4 py-3 font-bold text-brand-navy">
                      {formatMoney(item.pricing.final_payable, item.pricing.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={item.batch.status} />
                        <StatusBadge status={item.batch.registration_status} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Link
                          href={`/admin/batches/${item.batch.id}`}
                          className="rounded-lg border border-brand-border p-1.5 hover:bg-brand-light"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Batch?"
        description={`Delete batch "${deleteTarget?.batch.batch_code}"? Batches with confirmed enrolments cannot be deleted.`}
        confirmLabel="Delete Batch"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
