import Link from "next/link";

interface SkillwalkLogoProps {
  variant?: "light" | "dark";
  showTagline?: boolean;
  href?: string;
}

export function SkillwalkLogo({
  variant = "light",
  showTagline = false,
  href = "/",
}: SkillwalkLogoProps) {
  const isDark = variant === "dark";

  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-3 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow"
      aria-label="Skillwalk Home"
    >
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl p-1.5 transition ${
          isDark
            ? "bg-white/10 ring-1 ring-white/20 group-hover:ring-brand-yellow"
            : "bg-brand-navy shadow-sm ring-1 ring-brand-navy/10 group-hover:ring-brand-yellow"
        }`}
      >
        <svg viewBox="0 0 40 40" fill="none" className="h-full w-full">
          <path
            d="M7 31V20C7 15.0294 11.0294 11 16 11H17.5V31H7Z"
            fill={isDark ? "#FFFFFF" : "#FFFFFF"}
            fillOpacity={isDark ? 0.92 : 0.95}
          />
          <path
            d="M33 31V20C33 15.0294 28.9706 11 24 11H22.5V31H33Z"
            fill="#FCD115"
          />
          <path
            d="M12 29L20 13L28 29H22.5L20 23.5L17.5 29H12Z"
            fill="#FCD115"
          />
          <circle cx="20" cy="7.5" r="3" fill="#FCD115" />
        </svg>
      </div>
      <div className="flex flex-col">
        <span className="text-xl font-extrabold tracking-tight leading-none">
          <span className={isDark ? "text-white" : "text-brand-navy"}>SKILL</span>
          <span className="text-brand-yellow">WALK</span>
        </span>
        {showTagline && (
          <span
            className={`mt-1 text-[10px] font-bold uppercase tracking-[0.14em] ${
              isDark ? "text-white/75" : "text-brand-muted"
            }`}
          >
            Learn. Grow. Move Forward.
          </span>
        )}
      </div>
    </Link>
  );
}
