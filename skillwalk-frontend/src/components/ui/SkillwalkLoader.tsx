export function SkillwalkLoader({
  fullPage = false,
  label = "Loading...",
}: {
  fullPage?: boolean;
  label?: string;
}) {
  return (
    <div
      className={
        fullPage
          ? "flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 p-8"
          : "flex flex-col items-center justify-center gap-3 p-6"
      }
      role="status"
      aria-live="polite"
    >
      <div className="relative flex h-16 w-16 items-center justify-center">
        <div
          className="absolute inset-0 animate-spin rounded-full border-[3px] border-[#011F6B]/15 border-t-[#FCB115]"
          aria-hidden="true"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/skillwalk-icon.png"
          alt="SkillWalk"
          className="h-9 w-9 object-contain"
        />
      </div>
      {label && <p className="text-xs font-bold tracking-wide text-[#011F6B]">{label}</p>}
    </div>
  );
}
