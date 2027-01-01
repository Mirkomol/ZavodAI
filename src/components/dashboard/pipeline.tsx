import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { FloorLoad } from "@/modules/analytics/service";

/** Zayavka yöli chapdan öngga: har bölimda nechta ish turibdi, tiqilgani qizil. */
export function Pipeline({ floors }: { floors: FloorLoad[] }) {
  const t = useTranslations();
  return (
    <ol className="card grid grid-cols-2 overflow-hidden sm:grid-cols-3 xl:grid-cols-6">
      {floors.map(({ stage, total, stuck }, index) => (
        <li key={stage} className="relative shadow-[1px_1px_0_var(--color-steel-200)]">
          <Link
            href={stage === "delivery" ? "/deliveries" : "/requisitions"}
            className="grid h-full content-start gap-1 p-4 hover:bg-steel-50"
          >
            <span className="text-sm text-steel-700">
              {index + 1}. {t(`stages.${stage}`)}
            </span>
            <span
              className={cn(
                "font-display text-3xl font-bold leading-tight",
                total === 0 && "text-steel-500",
              )}
            >
              {total}
            </span>
            {stuck > 0 ? (
              <span className="w-fit rounded-full bg-late-soft px-2 py-0.5 text-xs font-medium text-late">
                {t(stage === "delivery" ? "dashboard.lateCount" : "dashboard.stuckCount", {
                  count: stuck,
                })}
              </span>
            ) : null}
          </Link>
          {index < floors.length - 1 ? (
            <span
              aria-hidden
              className="absolute -right-2.5 top-1/2 z-10 hidden size-5 -translate-y-1/2 place-items-center rounded-full bg-sheet text-steel-500 shadow-[0_0_0_1px_var(--color-steel-200)] xl:grid"
            >
              <ChevronRight className="size-3.5" />
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
