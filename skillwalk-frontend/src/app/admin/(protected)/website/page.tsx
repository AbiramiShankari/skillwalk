"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import type { CmsPageWithSections, CmsSection } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminWebsiteCmsPage() {
  const { pushToast } = useToast();
  const [pages, setPages] = useState<CmsPageWithSections[]>([]);
  const [selectedSlug, setSelectedSlug] = useState("home");
  const [drafts, setDrafts] = useState<
    Record<string, { title: string; subtitle: string; contentJson: string; is_visible: boolean }>
  >({});

  const load = useCallback(async () => {
    const res = await adminService.listCmsPages();
    setPages(res.data);
    const nextDrafts: Record<
      string,
      { title: string; subtitle: string; contentJson: string; is_visible: boolean }
    > = {};
    for (const p of res.data) {
      for (const s of p.sections) {
        nextDrafts[s.id] = {
          title: s.title || "",
          subtitle: s.subtitle || "",
          contentJson: JSON.stringify(s.content, null, 2),
          is_visible: s.is_visible,
        };
      }
    }
    setDrafts(nextDrafts);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const currentPage = pages.find((p) => p.page.slug === selectedSlug) || pages[0];

  const handleSaveSection = async (section: CmsSection) => {
    const draft = drafts[section.id];
    if (!draft) return;
    try {
      const parsedContent = JSON.parse(draft.contentJson);
      await adminService.updateCmsSection(section.id, {
        title: draft.title,
        subtitle: draft.subtitle,
        content: parsedContent,
        sort_order: section.sort_order,
        is_visible: draft.is_visible,
      });
      pushToast({
        type: "success",
        title: `Updated "${section.section_key}"`,
        description: "Public website cache revalidated automatically.",
      });
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Save failed",
        description: err instanceof Error ? err.message : "Ensure valid JSON content",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Website CMS</h1>
          <p className="text-sm text-brand-muted">
            Manage homepage hero, audience pathways, Why Skillwalk, FAQs, contact info, social links, footer, and promo banners.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {pages.map((p) => (
            <button
              key={p.page.id}
              type="button"
              onClick={() => setSelectedSlug(p.page.slug)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                currentPage?.page.slug === p.page.slug
                  ? "bg-brand-navy text-white"
                  : "border border-brand-border bg-white text-brand-ink"
              }`}
            >
              {p.page.title}
            </button>
          ))}
        </div>
      </div>

      {currentPage && (
        <div className="space-y-5">
          {currentPage.sections.map((section) => {
            const draft = drafts[section.id];
            if (!draft) return null;
            return (
              <div
                key={section.id}
                className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="rounded-md bg-brand-yellow-soft px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                      {section.section_key}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={draft.is_visible}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [section.id]: { ...draft, is_visible: e.target.checked },
                          }))
                        }
                      />
                      Visible on site
                    </label>
                    <button
                      type="button"
                      onClick={() => handleSaveSection(section)}
                      className="sw-btn-primary px-4 py-1.5 text-xs"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Section
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="sw-label">Section Title</label>
                    <input
                      type="text"
                      className="sw-input"
                      value={draft.title}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [section.id]: { ...draft, title: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="sw-label">Section Subtitle</label>
                    <input
                      type="text"
                      className="sw-input"
                      value={draft.subtitle}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [section.id]: { ...draft, subtitle: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="sw-label">Structured Content (JSON: CTAs, Images, FAQs, Contact, Links)</label>
                  <textarea
                    rows={7}
                    className="sw-input font-mono text-xs"
                    value={draft.contentJson}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [section.id]: { ...draft, contentJson: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
