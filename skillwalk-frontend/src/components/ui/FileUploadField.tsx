"use client";

import React, { useState } from "react";
import { Upload, Loader2 } from "lucide-react";
import { adminService } from "@/services/admin.service";
import { useToast } from "./ToastProvider";

interface FileUploadFieldProps {
  label: string;
  value?: string | null;
  folder?: string;
  accept?: string;
  onChange: (url: string, originalName?: string) => void;
}

export function FileUploadField({
  label,
  value,
  folder = "general",
  accept = "image/png,image/jpeg,image/webp,application/pdf",
  onChange,
}: FileUploadFieldProps) {
  const [uploading, setUploading] = useState(false);
  const { pushToast } = useToast();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminService.uploadFile(file, folder);
      onChange(res.data.file_url, res.data.original_name);
      pushToast({ type: "success", title: "File uploaded", description: res.data.original_name });
    } catch (err) {
      pushToast({
        type: "error",
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Could not upload file",
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <label className="sw-label">{label}</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://... or upload a file"
          className="sw-input flex-1"
        />
        <label className="sw-btn-outline cursor-pointer shrink-0">
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          <span>{uploading ? "Uploading..." : "Upload"}</span>
          <input
            type="file"
            accept={accept}
            className="hidden"
            disabled={uploading}
            onChange={handleFile}
          />
        </label>
      </div>
    </div>
  );
}
