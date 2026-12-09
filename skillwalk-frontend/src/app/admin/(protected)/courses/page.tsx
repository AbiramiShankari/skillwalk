"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Copy,
  Edit3,
  FolderPlus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { Course, CourseCategory } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { formatMoney, humanizeEnum } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminCoursesPage() {
  const { pushToast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [showCatPanel, setShowCatPanel] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, catRes] = await Promise.all([
        adminService.listCourses({
          search: search || undefined,
          status: statusFilter || undefined,
          page,
          per_page: 15,
        }),
        adminService.listCategories(),
      ]);
      setCourses(cRes.data.items);
      setTotalPages(cRes.data.pagination.total_pages);
      setCategories(catRes.data);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Failed to load courses",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page, pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePublishChange = async (course: Course, status: "published" | "draft" | "archived") => {
    try {
      await adminService.publishCourse(course.id, status);
      pushToast({ type: "success", title: `Course marked ${status}` });
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Status update failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDuplicate = async (course: Course) => {
    try {
      await adminService.duplicateCourse(course.id);
      pushToast({ type: "success", title: "Course duplicated as draft" });
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Duplicate failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminService.deleteCourse(deleteTarget.id);
      pushToast({ type: "success", title: "Course deleted" });
      setDeleteTarget(null);
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await adminService.createCategory({ name: newCategoryName.trim() });
      setNewCategoryName("");
      pushToast({ type: "success", title: "Category added" });
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Category error",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Course Management</h1>
          <p className="text-sm text-brand-muted">
            Create, edit, duplicate, publish, archive, and organize Skillwalk courses.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowCatPanel((v) => !v)}
            className="sw-btn-outline"
          >
            <FolderPlus className="h-4 w-4" />
            Categories ({categories.length})
          </button>
          <Link href="/admin/courses/new" className="sw-btn-primary">
            <Plus className="h-4 w-4" />
            New Course
          </Link>
        </div>
      </div>

      {showCatPanel && (
        <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-brand-navy">
            Course Categories
          </h2>
          <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name (e.g. Cloud & DevOps)"
              className="sw-input max-w-sm"
            />
            <button type="submit" className="sw-btn-navy">
              Add Category
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center gap-2 rounded-full border border-brand-border bg-brand-light px-3 py-1 text-xs font-bold text-brand-ink"
              >
                {cat.name}
                <button
                  type="button"
                  onClick={async () => {
                    await adminService.deleteCategory(cat.id);
                    load();
                  }}
                  className="text-rose-600 hover:text-rose-800"
                  aria-label={`Delete ${cat.name}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap gap-3 rounded-2xl border border-brand-border bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-brand-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search courses by name or slug..."
            className="sw-input pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="sw-input w-44"
        >
          <option value="">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-brand-border bg-white" />
      ) : courses.length === 0 ? (
        <EmptyState
          title="No courses found"
          description="Create your first Skillwalk course to start building curriculum modules and batches."
          action={
            <Link href="/admin/courses/new" className="sw-btn-primary">
              <Plus className="h-4 w-4" />
              Create Course
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-brand-border bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-light text-xs font-extrabold uppercase tracking-wider text-brand-muted">
                <tr>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Audience & Mode</th>
                  <th className="px-4 py-3">Fee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {courses.map((course) => (
                  <tr key={course.id} className="hover:bg-brand-light/40">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/courses/${course.id}`}
                        className="font-bold text-brand-ink hover:text-brand-navy hover:underline"
                      >
                        {course.name}
                      </Link>
                      <p className="text-xs text-brand-muted">/{course.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {humanizeEnum(course.target_audience)} · {humanizeEnum(course.learning_mode)}
                    </td>
                    <td className="px-4 py-3 font-bold text-brand-navy">
                      {formatMoney(course.standard_price, course.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={course.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        {course.status !== "published" ? (
                          <button
                            type="button"
                            onClick={() => handlePublishChange(course, "published")}
                            className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePublishChange(course, "draft")}
                            className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100"
                          >
                            Unpublish
                          </button>
                        )}
                        <Link
                          href={`/admin/courses/${course.id}`}
                          className="rounded-lg border border-brand-border p-1.5 text-brand-ink hover:bg-brand-light"
                          title="Edit"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(course)}
                          className="rounded-lg border border-brand-border p-1.5 text-brand-ink hover:bg-brand-light"
                          title="Duplicate"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(course)}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Delete"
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

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="sw-btn-outline"
          >
            Previous
          </button>
          <span className="text-xs font-bold">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="sw-btn-outline"
          >
            Next
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Course?"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? Courses with active enrolments should be archived instead.`}
        confirmLabel="Delete Course"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
