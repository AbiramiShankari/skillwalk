"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, Plus, Search, UserPlus, X } from "lucide-react";
import type { BatchDetail, Student, StudentDetail } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { formatDate, formatMoney, humanizeEnum } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminStudentsPage() {
  const { pushToast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [batches, setBatches] = useState<BatchDetail[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [selectedDetail, setSelectedDetail] = useState<StudentDetail | null>(null);
  const [enrolModalOpen, setEnrolModalOpen] = useState(false);

  // Enrol modal form
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [audienceType, setAudienceType] = useState("graduates");
  const [batchId, setBatchId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [initialPayment, setInitialPayment] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("upi");

  // Record payment inside drawer
  const [payEnrolmentId, setPayEnrolmentId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payRef, setPayRef] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, bRes] = await Promise.all([
        adminService.listStudents({
          search: search || undefined,
          status: statusFilter || undefined,
          per_page: 50,
        }),
        adminService.listBatches({ per_page: 100 }),
      ]);
      setStudents(sRes.data.items);
      setBatches(bRes.data.items);
      if (!batchId && bRes.data.items[0]) {
        setBatchId(bRes.data.items[0].batch.id);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, batchId]);

  useEffect(() => {
    load();
  }, [load]);

  const openStudent = async (id: string) => {
    const res = await adminService.getStudent(id);
    setSelectedDetail(res.data);
    setPayEnrolmentId(res.data.enrolments[0]?.enrolment.id || "");
  };

  const handleCreateEnrolment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminService.createEnrolment({
        full_name: fullName,
        email,
        phone,
        audience_type: audienceType,
        batch_id: batchId,
        coupon_code: couponCode || null,
        initial_payment_amount: Number.parseFloat(initialPayment || "0"),
        payment_method: paymentMethod,
      });
      pushToast({ type: "success", title: "Student enrolled & seat reserved" });
      setEnrolModalOpen(false);
      setFullName("");
      setEmail("");
      setPhone("");
      setCouponCode("");
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Enrolment failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payEnrolmentId || !payAmount) return;
    try {
      await adminService.recordPayment({
        enrolment_id: payEnrolmentId,
        amount: Number.parseFloat(payAmount),
        payment_method: paymentMethod,
        transaction_reference: payRef || null,
      });
      pushToast({ type: "success", title: "Payment recorded" });
      setPayAmount("");
      setPayRef("");
      if (selectedDetail) openStudent(selectedDetail.student.id);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Payment error",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Student & Enrolment Management</h1>
          <p className="text-sm text-brand-muted">
            Inspect student profiles, enrolment history, batch assignments, and fee payments.
          </p>
        </div>
        <button type="button" onClick={() => setEnrolModalOpen(true)} className="sw-btn-primary">
          <UserPlus className="h-4 w-4" />
          New Student Enrolment
        </button>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-brand-border bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-brand-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student code, name, email, or phone..."
            className="sw-input pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sw-input w-44"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="graduated">Graduated</option>
          <option value="inactive">Inactive</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-brand-border bg-white" />
      ) : students.length === 0 ? (
        <EmptyState
          title="No students registered yet"
          description="Students appear automatically when learners register on the public website or when you enrol a student here."
          action={
            <button type="button" onClick={() => setEnrolModalOpen(true)} className="sw-btn-primary">
              <Plus className="h-4 w-4" />
              Enrol First Student
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-brand-border bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-light text-xs font-extrabold uppercase tracking-wider text-brand-muted">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Audience</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-brand-light/40">
                    <td className="px-4 py-3">
                      <p className="font-bold text-brand-ink">{st.full_name}</p>
                      <p className="text-xs font-semibold text-brand-navy">{st.student_code}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p>{st.email}</p>
                      <p className="text-brand-muted">{st.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {humanizeEnum(st.audience_type)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={st.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openStudent(st.id)}
                        className="sw-btn-outline px-3 py-1.5 text-xs"
                      >
                        View History
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Student Detail Drawer */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-brand-ink/50">
          <div className="h-full w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-editorial space-y-6">
            <div className="flex items-start justify-between border-b border-brand-border pb-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                  {selectedDetail.student.student_code}
                </span>
                <h2 className="text-2xl font-extrabold text-brand-ink">
                  {selectedDetail.student.full_name}
                </h2>
                <p className="text-xs text-brand-muted">
                  {selectedDetail.student.email} · {selectedDetail.student.phone}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedDetail(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-brand-navy">
                Enrolments & Batches
              </h3>
              <div className="mt-3 space-y-3">
                {selectedDetail.enrolments.map((item) => (
                  <div
                    key={item.enrolment.id}
                    className="rounded-xl border border-brand-border bg-brand-light/50 p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-brand-navy">
                        {item.enrolment.enrolment_number}
                      </span>
                      <div className="flex gap-1.5">
                        <StatusBadge status={item.enrolment.status} />
                        <StatusBadge status={item.enrolment.payment_status} />
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-brand-ink">{item.course_name}</p>
                    <p className="text-brand-muted">
                      Batch: {item.batch_code} · {item.batch_name}
                    </p>
                    <div className="mt-2 flex items-center justify-between border-t border-brand-border pt-2 font-semibold">
                      <span>
                        Paid: {formatMoney(item.enrolment.amount_paid, item.enrolment.currency)} /{" "}
                        {formatMoney(item.enrolment.total_payable, item.enrolment.currency)}
                      </span>
                      {item.enrolment.status === "confirmed" && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminService.cancelEnrolment(item.enrolment.id);
                            pushToast({ type: "info", title: "Enrolment cancelled & seat released" });
                            openStudent(selectedDetail.student.id);
                          }}
                          className="text-rose-600 hover:underline"
                        >
                          Cancel Enrolment
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {selectedDetail.enrolments.length > 0 && (
              <form
                onSubmit={handleRecordPayment}
                className="rounded-xl border border-brand-border bg-brand-light p-4 space-y-3"
              >
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                  <CreditCard className="h-4 w-4" />
                  Record Payment
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    className="sw-input bg-white"
                    value={payEnrolmentId}
                    onChange={(e) => setPayEnrolmentId(e.target.value)}
                  >
                    {selectedDetail.enrolments.map((item) => (
                      <option key={item.enrolment.id} value={item.enrolment.id}>
                        {item.enrolment.enrolment_number} ({item.batch_code})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Amount"
                    className="sw-input bg-white"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                  <select
                    className="sw-input bg-white"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Transaction Ref"
                    className="sw-input bg-white"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                  />
                </div>
                <button type="submit" className="sw-btn-primary text-xs">
                  Record Payment
                </button>
              </form>
            )}

            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-brand-navy">
                Payment History
              </h3>
              <div className="mt-2 space-y-2">
                {selectedDetail.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-brand-border px-3.5 py-2 text-xs"
                  >
                    <span>
                      {formatDate(p.paid_at)} · {humanizeEnum(p.payment_method)}
                      {p.transaction_reference ? ` (${p.transaction_reference})` : ""}
                    </span>
                    <span className="font-bold text-emerald-700">
                      {formatMoney(p.amount, p.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Enrolment Modal */}
      {enrolModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-ink/50 p-4">
          <form
            onSubmit={handleCreateEnrolment}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-editorial space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-brand-navy">Admin Student Enrolment</h2>
              <button type="button" onClick={() => setEnrolModalOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="sw-label">Full Name *</label>
                <input className="sw-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
              <div>
                <label className="sw-label">Email *</label>
                <input type="email" className="sw-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div>
                <label className="sw-label">Phone *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  placeholder="10-digit mobile number"
                  className="sw-input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  required
                />
              </div>
              <div>
                <label className="sw-label">Audience</label>
                <select className="sw-input" value={audienceType} onChange={(e) => setAudienceType(e.target.value)}>
                  <option value="students">Student</option>
                  <option value="graduates">Graduate</option>
                  <option value="professionals">Professional</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="sw-label">Batch *</label>
                <select className="sw-input" value={batchId} onChange={(e) => setBatchId(e.target.value)} required>
                  {batches.map((b) => (
                    <option key={b.batch.id} value={b.batch.id}>
                      {b.batch.batch_code} · {b.course_name} ({b.batch.available_seats} seats left)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="sw-label">Coupon Code</label>
                <input className="sw-input uppercase" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} />
              </div>
              <div>
                <label className="sw-label">Initial Payment</label>
                <input type="number" step="0.01" className="sw-input" value={initialPayment} onChange={(e) => setInitialPayment(e.target.value)} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEnrolModalOpen(false)} className="sw-btn-outline">
                Cancel
              </button>
              <button type="submit" className="sw-btn-primary">
                Confirm Enrolment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
