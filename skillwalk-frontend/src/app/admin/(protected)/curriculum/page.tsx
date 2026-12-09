"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, BookOpen, Eye, EyeOff, FileText, Plus, Trash2 } from "lucide-react";
import type { Course, CurriculumLesson, CurriculumModule, PublicCurriculumModule } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminCurriculumPage() {
  const { pushToast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [modules, setModules] = useState<PublicCurriculumModule[]>([]);
  const [loading, setLoading] = useState(false);

  // Module form state
  const [modTitle, setModTitle] = useState("");
  const [modDesc, setModDesc] = useState("");
  const [modDuration, setModDuration] = useState(120);

  // Lesson modal/panel state
  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const [lessonChapter, setLessonChapter] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonTopics, setLessonTopics] = useState("");
  const [lessonDuration, setLessonDuration] = useState(45);
  const [lessonDocUrl, setLessonDocUrl] = useState("");
  const [lessonDocName, setLessonDocName] = useState("");

  useEffect(() => {
    adminService.listCourses({ per_page: 100 }).then((res) => {
      setCourses(res.data.items);
      if (res.data.items[0]) {
        setSelectedCourseId(res.data.items[0].id);
      }
    });
  }, []);

  const loadCurriculum = useCallback(async () => {
    if (!selectedCourseId) return;
    setLoading(true);
    try {
      const res = await adminService.getCourseCurriculum(selectedCourseId);
      setModules(res.data);
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId]);

  useEffect(() => {
    loadCurriculum();
  }, [loadCurriculum]);

  const handleAddModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !modTitle.trim()) return;
    try {
      await adminService.createModule({
        course_id: selectedCourseId,
        title: modTitle.trim(),
        description: modDesc.trim() || null,
        duration_minutes: modDuration,
        is_published: true,
      });
      setModTitle("");
      setModDesc("");
      pushToast({ type: "success", title: "Module added" });
      loadCurriculum();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Module creation failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleMoveModule = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= modules.length) return;
    const copy = [...modules];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    const items = copy.map((m, idx) => ({ id: m.module.id, sort_order: idx }));
    await adminService.reorderModules(items);
    loadCurriculum();
  };

  const toggleModulePublish = async (m: CurriculumModule) => {
    await adminService.updateModule(m.id, {
      course_id: m.course_id,
      title: m.title,
      description: m.description,
      duration_minutes: m.duration_minutes,
      is_published: !m.is_published,
    });
    loadCurriculum();
  };

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModuleId || !lessonTitle.trim()) return;
    try {
      await adminService.createLesson({
        module_id: activeModuleId,
        chapter_title: lessonChapter.trim() || null,
        title: lessonTitle.trim(),
        topics: lessonTopics
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        duration_minutes: lessonDuration,
        supporting_document_url: lessonDocUrl || null,
        supporting_document_name: lessonDocName || null,
        is_published: true,
      });
      setLessonChapter("");
      setLessonTitle("");
      setLessonTopics("");
      setLessonDocUrl("");
      setLessonDocName("");
      setActiveModuleId(null);
      pushToast({ type: "success", title: "Lesson added" });
      loadCurriculum();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Lesson creation failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const toggleLessonPublish = async (l: CurriculumLesson) => {
    await adminService.updateLesson(l.id, {
      module_id: l.module_id,
      chapter_title: l.chapter_title,
      title: l.title,
      description: l.description,
      topics: l.topics,
      duration_minutes: l.duration_minutes,
      supporting_document_url: l.supporting_document_url,
      supporting_document_name: l.supporting_document_name,
      is_published: !l.is_published,
    });
    loadCurriculum();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Curriculum Builder</h1>
          <p className="text-sm text-brand-muted">
            Organize Course → Modules → Chapters/Lessons → Topics and supporting documents.
          </p>
        </div>

        <div className="min-w-[260px]">
          <label className="sw-label">Select Course</label>
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="sw-input"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Add Module Form */}
      {selectedCourseId && (
        <form
          onSubmit={handleAddModule}
          className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs space-y-3"
        >
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-brand-navy">
            Add Curriculum Module
          </h2>
          <div className="grid gap-3 md:grid-cols-4">
            <input
              type="text"
              value={modTitle}
              onChange={(e) => setModTitle(e.target.value)}
              placeholder="Module title (e.g. Distributed APIs in Rust)"
              className="sw-input md:col-span-2"
              required
            />
            <input
              type="number"
              value={modDuration}
              onChange={(e) => setModDuration(Number(e.target.value))}
              placeholder="Duration (mins)"
              className="sw-input"
            />
            <button type="submit" className="sw-btn-primary">
              <Plus className="h-4 w-4" />
              Add Module
            </button>
          </div>
          <input
            type="text"
            value={modDesc}
            onChange={(e) => setModDesc(e.target.value)}
            placeholder="Brief module description (optional)"
            className="sw-input"
          />
        </form>
      )}

      {/* Modules List */}
      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-brand-border bg-white" />
      ) : modules.length === 0 ? (
        <EmptyState
          title="No curriculum modules for this course yet"
          description="Add your first module above, then attach lessons, topics, and downloadable PDFs/workbooks."
        />
      ) : (
        <div className="space-y-4">
          {modules.map(({ module, lessons }, idx) => (
            <div
              key={module.id}
              className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                    Module {idx + 1} · {module.duration_minutes} mins
                  </span>
                  <h3 className="text-lg font-extrabold text-brand-ink">{module.title}</h3>
                  {module.description && (
                    <p className="text-xs text-brand-muted">{module.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleMoveModule(idx, -1)}
                    disabled={idx === 0}
                    className="rounded-lg border border-brand-border p-1.5 disabled:opacity-40"
                    title="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveModule(idx, 1)}
                    disabled={idx === modules.length - 1}
                    className="rounded-lg border border-brand-border p-1.5 disabled:opacity-40"
                    title="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleModulePublish(module)}
                    className="rounded-lg border border-brand-border px-2.5 py-1.5 text-xs font-bold"
                  >
                    {module.is_published ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <Eye className="h-3.5 w-3.5" /> Visible
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <EyeOff className="h-3.5 w-3.5" /> Hidden
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModuleId(module.id)}
                    className="sw-btn-navy px-3 py-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Lesson
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminService.deleteModule(module.id);
                      loadCurriculum();
                    }}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {activeModuleId === module.id && (
                <form
                  onSubmit={handleAddLesson}
                  className="mt-4 rounded-xl border border-brand-navy/20 bg-brand-light p-4 space-y-3"
                >
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                    New Lesson / Topic
                  </h4>
                  <div className="grid gap-3 md:grid-cols-3">
                    <input
                      type="text"
                      value={lessonChapter}
                      onChange={(e) => setLessonChapter(e.target.value)}
                      placeholder="Chapter title (optional)"
                      className="sw-input bg-white"
                    />
                    <input
                      type="text"
                      value={lessonTitle}
                      onChange={(e) => setLessonTitle(e.target.value)}
                      placeholder="Lesson title *"
                      className="sw-input bg-white"
                      required
                    />
                    <input
                      type="number"
                      value={lessonDuration}
                      onChange={(e) => setLessonDuration(Number(e.target.value))}
                      placeholder="Duration (mins)"
                      className="sw-input bg-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={lessonTopics}
                    onChange={(e) => setLessonTopics(e.target.value)}
                    placeholder="Comma-separated topics (e.g. Routing, Middleware, Error Handling)"
                    className="sw-input bg-white"
                  />
                  <FileUploadField
                    label="Supporting Document (PDF / DOCX)"
                    folder="curriculum"
                    accept="application/pdf,.docx"
                    value={lessonDocUrl}
                    onChange={(url, origName) => {
                      setLessonDocUrl(url);
                      if (origName) setLessonDocName(origName);
                    }}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveModuleId(null)}
                      className="sw-btn-outline"
                    >
                      Cancel
                    </button>
                    <button type="submit" className="sw-btn-primary">
                      Save Lesson
                    </button>
                  </div>
                </form>
              )}

              {/* Lessons */}
              {lessons.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-brand-border pt-4">
                  {lessons.map((l) => (
                    <div
                      key={l.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-light/60 px-4 py-2.5 text-sm"
                    >
                      <div>
                        <div className="flex items-center gap-2 font-bold text-brand-ink">
                          <BookOpen className="h-3.5 w-3.5 text-brand-navy" />
                          <span>
                            {l.chapter_title ? `${l.chapter_title}: ` : ""}
                            {l.title}
                          </span>
                          <span className="text-xs font-normal text-brand-muted">
                            ({l.duration_minutes} mins)
                          </span>
                        </div>
                        {l.supporting_document_url && (
                          <a
                            href={l.supporting_document_url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-navy hover:underline"
                          >
                            <FileText className="h-3 w-3" />
                            {l.supporting_document_name || "Attachment"}
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleLessonPublish(l)}
                          className="rounded-lg border border-brand-border bg-white px-2 py-1 text-xs font-bold"
                        >
                          {l.is_published ? "Published" : "Hidden"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminService.deleteLesson(l.id);
                            loadCurriculum();
                          }}
                          className="rounded-lg border border-rose-200 bg-white p-1 text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
