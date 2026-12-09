"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Edit3, Plus, Trash2, X } from "lucide-react";
import type { TrainerDetail } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminTrainersPage() {
  const { pushToast } = useToast();
  const [trainers, setTrainers] = useState<TrainerDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [expertise, setExpertise] = useState("");
  const [yearsExp, setYearsExp] = useState(5);
  const [availability, setAvailability] = useState("available");
  const [linkedinUrl, setLinkedinUrl] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listTrainers({ per_page: 50 });
      setTrainers(res.data.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setFullName("");
    setEmail("");
    setPhone("");
    setHeadline("");
    setBio("");
    setPhotoUrl("");
    setExpertise("");
    setYearsExp(5);
    setAvailability("available");
    setLinkedinUrl("");
    setModalOpen(true);
  };

  const openEdit = (d: TrainerDetail) => {
    const t = d.trainer;
    setEditingId(t.id);
    setFullName(t.full_name);
    setEmail(t.email);
    setPhone(t.phone || "");
    setHeadline(t.headline);
    setBio(t.bio);
    setPhotoUrl(t.photo_url || "");
    setExpertise((t.expertise || []).join(", "));
    setYearsExp(t.years_experience);
    setAvailability(t.availability_status);
    setLinkedinUrl(t.linkedin_url || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      full_name: fullName,
      email,
      phone: phone || null,
      headline,
      bio,
      photo_url: photoUrl || null,
      expertise: expertise
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      years_experience: yearsExp,
      availability_status: availability,
      linkedin_url: linkedinUrl || null,
      is_active: true,
    };

    try {
      if (editingId) {
        await adminService.updateTrainer(editingId, payload);
        pushToast({ type: "success", title: "Trainer updated" });
      } else {
        await adminService.createTrainer(payload);
        pushToast({ type: "success", title: "Trainer added" });
      }
      setModalOpen(false);
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Save failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Trainer Management</h1>
          <p className="text-sm text-brand-muted">
            Manage faculty profiles, expertise, availability, and batch assignments.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="sw-btn-primary">
          <Plus className="h-4 w-4" />
          Add Trainer
        </button>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-brand-border bg-white" />
      ) : trainers.length === 0 ? (
        <EmptyState
          title="No trainers added yet"
          description="Add trainers and mentors so they can be assigned to Skillwalk cohorts."
          action={
            <button type="button" onClick={openCreate} className="sw-btn-primary">
              Add First Trainer
            </button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {trainers.map((d) => (
            <div
              key={d.trainer.id}
              className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-navy text-sm font-extrabold text-white">
                    {d.trainer.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.trainer.photo_url} alt={d.trainer.full_name} className="h-full w-full object-cover" />
                    ) : (
                      d.trainer.full_name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-brand-ink">{d.trainer.full_name}</h3>
                    <p className="text-xs font-semibold text-brand-navy">{d.trainer.headline}</p>
                    <p className="text-xs text-brand-muted">
                      {d.trainer.email} · {d.trainer.years_experience} yrs exp
                    </p>
                  </div>
                </div>
                <StatusBadge status={d.trainer.availability_status} />
              </div>

              <p className="mt-3 line-clamp-2 text-xs text-brand-muted">{d.trainer.bio}</p>

              {d.assigned_batches.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {d.assigned_batches.map((b) => (
                    <span
                      key={b.batch_id}
                      className="rounded-md bg-brand-light px-2 py-0.5 text-[11px] font-bold text-brand-navy"
                    >
                      {b.batch_code}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-4 flex justify-end gap-2 border-t border-brand-border pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(d)}
                  className="sw-btn-outline px-3 py-1.5 text-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await adminService.deleteTrainer(d.trainer.id);
                    pushToast({ type: "info", title: "Trainer removed" });
                    load();
                  }}
                  className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-ink/50 p-4">
          <form
            onSubmit={handleSave}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-editorial space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-brand-navy">
                {editingId ? "Edit Trainer" : "Add Trainer"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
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
                <label className="sw-label">Headline *</label>
                <input className="sw-input" value={headline} onChange={(e) => setHeadline(e.target.value)} required />
              </div>
              <div>
                <label className="sw-label">Years Experience</label>
                <input type="number" className="sw-input" value={yearsExp} onChange={(e) => setYearsExp(Number(e.target.value))} />
              </div>
              <div>
                <label className="sw-label">Availability</label>
                <select className="sw-input" value={availability} onChange={(e) => setAvailability(e.target.value)}>
                  <option value="available">Available</option>
                  <option value="partially_available">Partially Available</option>
                  <option value="unavailable">Unavailable</option>
                </select>
              </div>
              <div>
                <label className="sw-label">Phone</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  placeholder="10-digit mobile number"
                  className="sw-input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="sw-label">Expertise (comma separated)</label>
                <input className="sw-input" value={expertise} onChange={(e) => setExpertise(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <FileUploadField
                  label="Trainer Photograph"
                  folder="trainers"
                  value={photoUrl}
                  onChange={(u) => setPhotoUrl(u)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="sw-label">Professional Biography *</label>
                <textarea rows={3} className="sw-input" value={bio} onChange={(e) => setBio(e.target.value)} required />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="sw-btn-outline">
                Cancel
              </button>
              <button type="submit" className="sw-btn-primary">
                Save Trainer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
