import { humanizeEnum } from "@/lib/format";

const TONE_MAP: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  registration_open: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  open: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  confirmed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  available: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  converted: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  filling_fast: "bg-brand-yellow-soft text-brand-navy ring-brand-yellow",
  closing_soon: "bg-brand-yellow-soft text-brand-navy ring-brand-yellow",
  upcoming: "bg-blue-50 text-brand-navy ring-blue-200",
  ongoing: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  interested: "bg-blue-50 text-brand-navy ring-blue-200",
  new: "bg-brand-yellow-soft text-brand-navy ring-brand-yellow",
  contacted: "bg-sky-50 text-sky-700 ring-sky-200",
  follow_up: "bg-amber-50 text-amber-800 ring-amber-200",
  partial: "bg-amber-50 text-amber-800 ring-amber-200",
  partially_available: "bg-amber-50 text-amber-800 ring-amber-200",
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  completed: "bg-slate-100 text-slate-700 ring-slate-200",
  archived: "bg-slate-100 text-slate-600 ring-slate-200",
  closed: "bg-slate-100 text-slate-600 ring-slate-200",
  full: "bg-rose-50 text-rose-700 ring-rose-200",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
  not_interested: "bg-rose-50 text-rose-700 ring-rose-200",
  unavailable: "bg-rose-50 text-rose-700 ring-rose-200",
  suspended: "bg-rose-50 text-rose-700 ring-rose-200",
};

export function StatusBadge({ status }: { status: string }) {
  const tone =
    TONE_MAP[status.toLowerCase()] || "bg-slate-100 text-slate-700 ring-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${tone}`}
    >
      {humanizeEnum(status)}
    </span>
  );
}
