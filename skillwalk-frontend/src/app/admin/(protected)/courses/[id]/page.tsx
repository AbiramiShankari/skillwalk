"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { Course } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { CourseEditorForm } from "@/features/admin/CourseEditorForm";

export default function EditCoursePage() {
  const params = useParams<{ id: string }>();
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    adminService
      .getCourse(params.id)
      .then((res) => setCourse(res.data))
      .finally(() => setLoading(false));
  }, [params?.id]);

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-brand-border bg-white" />;
  }

  if (!course) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-700">
        Course not found.
      </div>
    );
  }

  return <CourseEditorForm existing={course} />;
}
