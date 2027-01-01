import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const TONES = [
  { tone: "late", fill: "bg-late-mark" },
  { tone: "warn", fill: "bg-warn-mark" },
  { tone: "ok", fill: "bg-ok-mark" },
] as const;

/** Yöldagi yuklarning qancha qismi kechikkan, yaqinlashgan va öz vaqtida. */
export function DeadlineBar({ counts }: { counts: Record<"late" | "warn" | "ok", number> }) {
  const t = useTranslations();
  const shown = TONES.filter(({ tone }) => counts[tone] > 0);
  if (shown.length === 0) return <p className="text-steel-700">{t("dashboard.noDeliveries")}</p>;
  return (
    <div className="grid gap-3">
      <div aria-hidden className="flex h-3 gap-0.5">
        {shown.map(({ tone, fill }) => (
          <span
            key={tone}
            style={{ flexGrow: counts[tone] }}
            className={cn("first:rounded-l-full last:rounded-r-full", fill)}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-6 gap-y-1">
        {TONES.map(({ tone, fill }) => (
          <li key={tone} className="flex items-baseline gap-2 text-sm">
            <span aria-hidden className={cn("size-2.5 rounded-full", fill)} />
            <span className="font-display text-2xl font-bold">{counts[tone]}</span>
            {t(`deliveries.${tone}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}
