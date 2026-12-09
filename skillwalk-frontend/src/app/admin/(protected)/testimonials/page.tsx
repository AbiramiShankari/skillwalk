"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Star, Trash2, X } from "lucide-react";
import type { Testimonial } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminTestimonialsPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<Testimonial[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [authorName, setAuthorName] = useState("");
  const [authorRole, setAuthorRole] = useState("");
  const [authorOrg, setAuthorOrg] = useState("");
  const [audience, setAudience] = useState("graduates");
  const [quote, setQuote] = useState("");
  const [rating, setRating] = useState(5);

  const load = useCallback(async () => {
    const res = await adminService.listTestimonials();
    setItems(res.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminService.createTestimonial({
        author_name: authorName,
        author_role: authorRole,
        author_organization: authorOrg || null,
        audience_type: audience,
        quote,
        rating,
        is_featured: true,
        is_published: true,
      });
      pushToast({ type: "success", title: "Testimonial published" });
      setAuthorName("");
      setAuthorRole("");
      setAuthorOrg("");
      setQuote("");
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
          <h1 className="text-2xl font-extrabold text-brand-ink">Testimonials</h1>
          <p className="text-sm text-brand-muted">
            Curate verified learner and professional stories displayed on the public website.
          </p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="sw-btn-primary">
          <Plus className="h-4 w-4" />
          Add Testimonial
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No testimonials added yet"
          description="Add learner stories to build social proof on the Skillwalk homepage."
          action={
            <button type="button" onClick={() => setModalOpen(true)} className="sw-btn-primary">
              Add First Testimonial
            </button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {items.map((t) => (
            <div key={t.id} className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-extrabold text-brand-ink">{t.author_name}</h3>
                  <p className="text-xs text-brand-muted">
                    {t.author_role} {t.author_organization ? `· ${t.author_organization}` : ""}
                  </p>
                </div>
                <StatusBadge status={t.is_published ? "published" : "draft"} />
              </div>
              <div className="mt-2 flex gap-1 text-brand-yellow">
                {Array.from({ length: t.rating }).map((_, idx) => (
                  <Star key={idx} className="h-3.5 w-3.5 fill-brand-yellow" />
                ))}
              </div>
              <p className="mt-3 text-sm text-brand-ink">&ldquo;{t.quote}&rdquo;</p>
              <div className="mt-4 flex justify-end gap-2 border-t border-brand-border pt-3">
                <button
                  type="button"
                  onClick={async () => {
                    await adminService.updateTestimonial(t.id, {
                      ...t,
                      is_published: !t.is_published,
                    });
                    load();
                  }}
                  className="sw-btn-outline px-3 py-1 text-xs"
                >
                  {t.is_published ? "Unpublish" : "Publish"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await adminService.deleteTestimonial(t.id);
                    load();
                  }}
                  className="rounded-xl border border-rose-200 px-3 py-1 text-xs text-rose-600"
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
          <form onSubmit={handleCreate} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-editorial space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-brand-navy">Add Testimonial</h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="sw-label">Author Name *</label>
                <input className="sw-input" value={authorName} onChange={(e) => setAuthorName(e.target.value)} required />
              </div>
              <div>
                <label className="sw-label">Role / Title *</label>
                <input className="sw-input" value={authorRole} onChange={(e) => setAuthorRole(e.target.value)} required />
              </div>
              <div>
                <label className="sw-label">Organization / College</label>
                <input className="sw-input" value={authorOrg} onChange={(e) => setAuthorOrg(e.target.value)} />
              </div>
              <div>
                <label className="sw-label">Audience</label>
                <select className="sw-input" value={audience} onChange={(e) => setAudience(e.target.value)}>
                  <option value="students">Student</option>
                  <option value="graduates">Graduate</option>
                  <option value="professionals">Professional</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="sw-label">Rating (1-5)</label>
                <input type="number" min={1} max={5} className="sw-input" value={rating} onChange={(e) => setRating(Number(e.target.value))} />
              </div>
              <div className="sm:col-span-2">
                <label className="sw-label">Quote *</label>
                <textarea rows={3} className="sw-input" value={quote} onChange={(e) => setQuote(e.target.value)} required />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="sw-btn-outline">
                Cancel
              </button>
              <button type="submit" className="sw-btn-primary">
                Save Testimonial
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
