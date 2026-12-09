import React from "react";
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-brand-border bg-brand-light/50 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-navy shadow-xs ring-1 ring-brand-border">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-bold text-brand-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-brand-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
