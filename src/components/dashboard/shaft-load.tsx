import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { FloorLoad } from "@/modules/analytics/service";

/** Bundan köpi chizilmaydi, lekin son doim töliq yoziladi. */
const MAX_CABINS = 12;

/** Lift shaxtasi butun zavod böyicha: har qavatda nechta zayavka turgani, tiqilgani qizil. */
export function ShaftLoad({ floors }: { floors: FloorLoad[] }) {
  const t = useTranslations();
  return (
    <div>
      <ol className="flex flex-col-reverse border-x-4 border-double border-steel-300 bg-sheet">
        {floors.map(({ stage, total, stuck }, index) => (
          <li key={stage} className="border-t border-steel-200 first:border-b">
            <Link
              href={stage === "delivery" ? "/deliveries" : "/requisitions"}
              className="grid min-h-14 grid-cols-[1.25rem_6.5rem_minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 hover:bg-steel-50"
            >
              <span className="text-center font-display text-xl font-bold text-steel-500">
                {index + 1}
              </span>
              <span className="text-sm">{t(`stages.${stage}`)}</span>
              <span aria-hidden className="flex flex-wrap gap-0.5">
                {Array.from({ length: Math.min(total, MAX_CABINS) }, (_, cabin) => (
                  <span
                    key={cabin}
                    className={cn(
                      "h-5 w-3.5 rounded-xs",
                      cabin < stuck ? "bg-late" : "bg-blueprint",
                    )}
                  />
                ))}
              </span>
              <span className="font-display text-xl font-bold">
                <span aria-hidden>{total}</span>
                <span className="sr-only">
                  {stuck > 0
                    ? t("dashboard.floorStuck", { total, stuck })
                    : t("dashboard.floor", { total })}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-steel-700">{t("dashboard.shaftHint")}</p>
    </div>
  );
}
