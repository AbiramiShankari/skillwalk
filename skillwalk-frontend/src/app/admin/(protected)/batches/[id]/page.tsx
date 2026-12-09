"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { BatchDetail } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { BatchEditorForm } from "@/features/admin/BatchEditorForm";

export default function EditBatchPage() {
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<BatchDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    adminService
      .getBatch(params.id)
      .then((res) => setDetail(res.data))
      .finally(() => setLoading(false));
  }, [params?.id]);

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-brand-border bg-white" />;
  }

  if (!detail) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-700">
        Batch not found.
      </div>
    );
  }

  return <BatchEditorForm existing={detail} />;
}
